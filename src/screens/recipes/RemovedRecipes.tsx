import { useDispatch, useDoc } from '../../app/store'
import { removeRecipeForGood, removedRecipes, restoreRecipe } from '../../core/recipes'
import type { Recipe } from '../../core/types'
import { useToast } from '../../ui/useToast'
import { RemovedList } from '../shared/RemovedList'
import { recipeCardId } from './elementIds'
import { useFocusAfterRender } from './useFocusAfterRender'
import { RECIPE_GONE_FOR_GOOD } from './words'

function restoreButtonId(recipe: Recipe): string {
  return `restore-recipe-${recipe.id}`
}

/** The recipes that were removed, each with a way back and a way to remove it for good. */
export function RemovedRecipes() {
  const dispatch = useDispatch()
  const toast = useToast()
  const focusAfterRender = useFocusAfterRender()
  const recipes = removedRecipes(useDoc())

  function restore(recipe: Recipe, neighbour: Recipe | undefined) {
    // The row is about to go: the focus moves to the next one, or follows the recipe to its card.
    focusAfterRender(neighbour ? restoreButtonId(neighbour) : recipeCardId(recipe.id))
    const undo = dispatch(restoreRecipe(recipe.id))
    toast({
      message: `${recipe.name} is back`,
      tone: 'success',
      action: { label: 'Undo', onAction: undo },
    })
  }

  function removeForGood(recipe: Recipe) {
    dispatch(removeRecipeForGood(recipe.id))
    toast({ message: `${recipe.name} is gone for good` })
  }

  return (
    <RemovedList
      title="Removed recipes"
      items={recipes}
      name={(recipe) => recipe.name}
      restoreId={restoreButtonId}
      onRestore={restore}
      onRemoveForGood={removeForGood}
    >
      {RECIPE_GONE_FOR_GOOD}
    </RemovedList>
  )
}
