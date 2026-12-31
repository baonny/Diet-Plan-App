import { ChefHat, Plus } from 'lucide-react'
import { useDoc } from '../app/store'
import { useToday } from '../app/today'
import { live } from '../core/doc'
import { recipesByProtein } from '../core/recipes'
import type { IsoDate, Recipe } from '../core/types'
import { ButtonLink } from '../ui/ButtonLink'
import { Chip } from '../ui/Chip'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import { Section } from '../ui/Section'
import { PlainList } from './recipes/PlainList'
import { RecipeCard } from './recipes/RecipeCard'
import { RemovedRecipes } from './recipes/RemovedRecipes'
import { recipesWithoutProtein } from './recipes/selectors'

/** Every recipe, grouped by its main protein. */
export function RecipesScreen() {
  const doc = useDoc()
  const today = useToday()
  const hasRecipes = live(doc.recipes).length > 0
  const withoutProtein = recipesWithoutProtein(doc)
  const addRecipe = (
    <ButtonLink to="/recipes/new" icon={Plus}>
      Add recipe
    </ButtonLink>
  )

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

        {hasRecipes &&
          recipesByProtein(doc).map(({ protein, recipes }) => (
            <Section
              key={protein.id}
              title={protein.name}
              count={recipes.length}
              action={protein.deleted ? <Chip tone="muted">removed</Chip> : undefined}
            >
              {recipes.length > 0 ? (
                <RecipeGrid recipes={recipes} today={today} />
              ) : (
                <p className="flex flex-wrap items-center text-ink-muted">
                  No {protein.name} recipes yet.
                  <ButtonLink
                    variant="ghost"
                    to={`/recipes/new?protein=${encodeURIComponent(protein.id)}`}
                  >
                    Add one<span className="sr-only"> {protein.name} recipe</span>
                  </ButtonLink>
                </p>
              )}
            </Section>
          ))}

        {/* Only after a sync that lost a protein: these would otherwise be listed nowhere. */}
        {withoutProtein.length > 0 && (
          <Section title="No main protein" count={withoutProtein.length}>
            <p className="text-ink-muted">Open a recipe and edit it to choose its main protein.</p>
            <RecipeGrid recipes={withoutProtein} today={today} />
          </Section>
        )}

        <RemovedRecipes />
      </div>
    </>
  )
}

function RecipeGrid({ recipes, today }: { recipes: Recipe[]; today: IsoDate }) {
  return (
    <PlainList className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {recipes.map((recipe) => (
        <li key={recipe.id}>
          <RecipeCard recipe={recipe} today={today} />
        </li>
      ))}
    </PlainList>
  )
}
