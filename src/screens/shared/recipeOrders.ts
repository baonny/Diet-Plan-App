import type { RecipeOrder } from '../../core/dishes'

/** The orders a list of recipes can be put in, with the words each is chosen by. */
export const RECIPE_ORDERS: { value: RecipeOrder; label: string }[] = [
  { value: 'name', label: 'A to Z' },
  { value: 'longest', label: 'Longest since cooked' },
  { value: 'most', label: 'Most cooked' },
]

/** The order written in an address or kept elsewhere as text. Anything else means A to Z. */
export function recipeOrderOf(text: string | null): RecipeOrder {
  return RECIPE_ORDERS.find((order) => order.value === text)?.value ?? 'name'
}
