import type { GroceryLine } from '../../core/grocery'

/**
 * The quieter words under an ingredient: its amounts side by side, then what it is for.
 * "5 cloves + 1 bulb · for 3 dishes", or just "for Beef stew" when no dish gives an amount.
 */
export function lineNote({ amounts, recipeNames }: GroceryLine): string {
  const [recipeName] = recipeNames
  const purpose =
    recipeNames.length === 1 ? `for ${recipeName}` : `for ${recipeNames.length} dishes`
  return amounts.length === 0 ? purpose : `${amounts.join(' + ')} · ${purpose}`
}

/**
 * Why a line that was bought is back on "to buy": the dishes chosen since then that need more
 * of it. undefined for a line that never came back.
 */
export function moreNeededNote({ neededFor }: GroceryLine): string | undefined {
  if (neededFor.length === 0) return undefined
  const dishes = neededFor.length > 2 ? `${neededFor.length} dishes` : neededFor.join(' and ')
  return `More needed for ${dishes}`
}
