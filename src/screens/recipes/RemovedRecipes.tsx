import { useDispatch, useDoc } from '../../app/store'
import { restoreRecipe } from '../../core/recipes'
import type { Id, Recipe } from '../../core/types'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Section } from '../../ui/Section'
import { useToast } from '../../ui/useToast'
import { recipeCardId } from './elementIds'
import { PlainList } from './PlainList'
import { removedRecipes } from './selectors'
import { useFocusAfterRender } from './useFocusAfterRender'

function restoreButtonId(recipeId: Id): string {
  return `restore-recipe-${recipeId}`
}

/** The recipes that were removed, each with a way back. Shows nothing when there are none. */
export function RemovedRecipes() {
  const dispatch = useDispatch()
  const toast = useToast()
  const focusAfterRender = useFocusAfterRender()
  const recipes = removedRecipes(useDoc())

  function restore(recipe: Recipe, neighbour: Recipe | undefined) {
    // The row is about to go: the focus moves to the next one, or follows the recipe to its card.
    focusAfterRender(neighbour ? restoreButtonId(neighbour.id) : recipeCardId(recipe.id))
    const undo = dispatch(restoreRecipe(recipe.id))
    toast({
      message: `${recipe.name} is back`,
      tone: 'success',
      action: { label: 'Undo', onAction: undo },
    })
  }

  if (recipes.length === 0) return null
  return (
    <Section title="Removed recipes" count={recipes.length}>
      <Card className="py-2">
        <PlainList className="divide-y divide-line">
          {recipes.map((recipe, index) => (
            <li key={recipe.id} className="flex items-center gap-3 py-2">
              <p className="min-w-0 flex-1 font-bold wrap-anywhere">{recipe.name}</p>
              <Button
                id={restoreButtonId(recipe.id)}
                variant="secondary"
                aria-label={`Restore ${recipe.name}`}
                onClick={() => restore(recipe, recipes[index + 1] ?? recipes[index - 1])}
              >
                Restore
              </Button>
            </li>
          ))}
        </PlainList>
      </Card>
    </Section>
  )
}
