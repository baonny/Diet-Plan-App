import { uncookedDishes } from '../../core/plans'
import { byName } from '../../core/proteins'
import type { Doc, Id, Recipe } from '../../core/types'

/**
 * The recipes of a plan's dishes still to cook that list no ingredients at all, each once,
 * A to Z. The grocery list cannot say what to buy for these.
 */
export function recipesWithoutIngredients(doc: Doc, planId: Id): Recipe[] {
  const recipes = uncookedDishes(doc, planId).flatMap((dish) => doc.recipes[dish.recipeId] ?? [])
  return [...new Set(recipes)].filter((recipe) => recipe.ingredients.length === 0).toSorted(byName)
}
