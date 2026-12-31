import { byName, proteinName } from '../../core/proteins'
import type { Dish, Doc } from '../../core/types'

/** A dish with the words a list shows for it. */
export interface DishRow {
  dish: Dish
  name: string
  /** The main protein of its recipe, or null when the recipe is not on this device. */
  protein: string | null
}

/** The dishes as rows, A to Z. A dish whose recipe was removed or is missing still gets its row. */
export function dishRows(doc: Doc, dishes: Dish[]): DishRow[] {
  return dishes
    .map((dish): DishRow => {
      const recipe = doc.recipes[dish.recipeId]
      if (recipe === undefined) return { dish, name: 'Unknown recipe', protein: null }
      return {
        dish,
        name: recipe.deleted ? `${recipe.name} (recipe removed)` : recipe.name,
        protein: proteinName(doc, recipe.mainProteinId),
      }
    })
    .toSorted(byName)
}
