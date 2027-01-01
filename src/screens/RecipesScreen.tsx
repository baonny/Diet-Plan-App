import { ChefHat, Plus } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { useDoc } from '../app/store'
import { useToday } from '../app/today'
import type { RecipeOrder } from '../core/dishes'
import { live } from '../core/doc'
import type { IsoDate, Recipe } from '../core/types'
import { ButtonLink } from '../ui/ButtonLink'
import { Chip } from '../ui/Chip'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import { Section } from '../ui/Section'
import { proteinSectionId } from './recipes/elementIds'
import { PlainList } from './recipes/PlainList'
import { RecipeCard } from './recipes/RecipeCard'
import { RemovedRecipes } from './recipes/RemovedRecipes'
import { recipeSections, recipesWithoutProtein, shownRecipes } from './recipes/selectors'
import { JumpButtons, JumpTarget } from './shared/JumpButtons'
import { RecipeOrderChoice } from './shared/RecipeOrderChoice'
import { recipeOrderOf } from './shared/recipeOrders'
import { RecipeSearch } from './shared/RecipeSearch'

/** Every recipe, grouped by its main protein, with a search and a choice of order. */
export function RecipesScreen() {
  const doc = useDoc()
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const search = params.get('search') ?? ''
  const order = recipeOrderOf(params.get('order'))

  const hasRecipes = live(doc.recipes).length > 0
  const sections = recipeSections(doc, search, order)
  const withoutProtein = shownRecipes(doc, recipesWithoutProtein(doc), search, order)
  const jumps = sections
    .filter(({ recipes }) => recipes.length > 0)
    .map(({ protein }) => ({ id: proteinSectionId(protein.id), name: protein.name }))
  const addRecipe = (
    <ButtonLink to="/recipes/new" icon={Plus}>
      Add recipe
    </ButtonLink>
  )

  /** The search and the order live in the address, so Back from a recipe returns to them. */
  function show(key: 'search' | 'order', value: string) {
    setParams(
      (now) => {
        const next = new URLSearchParams(now)
        if (value === '') next.delete(key)
        else next.set(key, value)
        return next
      },
      // In place and at once: Back skips the letters typed, and the box shows each as it comes.
      { replace: true, flushSync: true, preventScrollReset: true },
    )
  }

  return (
    <>
      <PageHeader title="Recipes" actions={hasRecipes ? addRecipe : undefined} />
      <div className="flex flex-col gap-6">
        {!hasRecipes && (
          <EmptyState
            icon={ChefHat}
            title="No recipes yet"
            text="Add the dishes you like to cook. A name is enough to start."
            action={addRecipe}
          />
        )}

        {hasRecipes && (
          <div className="flex flex-col gap-3">
            <div className="grid gap-3 md:grid-cols-[1fr_24rem]">
              <RecipeSearch value={search} onChange={(text) => show('search', text)} />
              <RecipeOrderChoice
                value={order}
                onChange={(next) => show('order', next === 'name' ? '' : next)}
              />
            </div>
            {jumps.length > 1 && <JumpButtons label="Jump to a protein" targets={jumps} />}
          </div>
        )}

        {hasRecipes && sections.length === 0 && withoutProtein.length === 0 && (
          <p role="status" className="wrap-anywhere text-ink-muted">
            No recipe has “{search.trim()}” in its name or its ingredients.
          </p>
        )}

        {hasRecipes &&
          sections.map(({ protein, recipes }) => (
            <JumpTarget key={protein.id} id={proteinSectionId(protein.id)}>
              <Section
                title={protein.name}
                count={recipes.length}
                action={
                  protein.deleted ? (
                    <Chip tone="muted">removed</Chip>
                  ) : (
                    <ButtonLink
                      variant="ghost"
                      icon={Plus}
                      to={`/recipes/new?protein=${encodeURIComponent(protein.id)}`}
                    >
                      Add<span className="sr-only"> a {protein.name} recipe</span>
                    </ButtonLink>
                  )
                }
              >
                {recipes.length > 0 ? (
                  <RecipeGrid recipes={recipes} today={today} order={order} />
                ) : (
                  <p className="text-ink-muted">No {protein.name} recipes yet.</p>
                )}
              </Section>
            </JumpTarget>
          ))}

        {/* Only after a sync that lost a protein: these would otherwise be listed nowhere. */}
        {withoutProtein.length > 0 && (
          <Section title="No main protein" count={withoutProtein.length}>
            <p className="text-ink-muted">Open a recipe and edit it to choose its main protein.</p>
            <RecipeGrid recipes={withoutProtein} today={today} order={order} />
          </Section>
        )}

        <RemovedRecipes />
      </div>
    </>
  )
}

interface RecipeGridProps {
  recipes: Recipe[]
  today: IsoDate
  order: RecipeOrder
}

function RecipeGrid({ recipes, today, order }: RecipeGridProps) {
  return (
    <PlainList className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {recipes.map((recipe) => (
        <li key={recipe.id}>
          {/* In the order of most cooked, a card says how often instead of how long ago. */}
          <RecipeCard recipe={recipe} today={today} showTimes={order === 'most'} />
        </li>
      ))}
    </PlainList>
  )
}
