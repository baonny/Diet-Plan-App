import type { GroceryLine } from '../../core/grocery'

/**
 * The quieter words under an ingredient: its amounts side by side, then what it is for.
 * "2 + 1 large · for 3 dishes", or just "for Beef stew" when no dish gives an amount.
 */
export function lineNote({ amounts, recipeNames }: GroceryLine): string {
  const [recipeName] = recipeNames
  const purpose =
    recipeNames.length === 1 ? `for ${recipeName}` : `for ${recipeNames.length} dishes`
  return amounts.length === 0 ? purpose : `${amounts.join(' + ')} · ${purpose}`
}
