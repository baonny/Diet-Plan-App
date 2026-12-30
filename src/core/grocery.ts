import { isToCook } from './dishes'
import { planDishes, putRow } from './doc'
import type { Command, Doc, Id } from './types'

/** One line of a plan's grocery list: an ingredient with the amounts its dishes ask for. */
export interface GroceryLine {
  /** Identifies the line within its plan. Pass it to setGroceryTick. */
  key: string
  /** The ingredient as it is spelled in the first dish that needs it. */
  name: string
  /** Every amount the dishes give for it, as written in the recipes. Nothing is added up. */
  amounts: string[]
  /** The recipes that need it, each named once. */
  recipeNames: string[]
  ticked: boolean
}

/** What makes two ingredients the same line: their name without capitals or extra spaces. */
export function groceryKey(name: string): string {
  // NFKC folds look-alike characters (full-width letters, "ﬁ") into their plain form.
  return name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
}

function tickId(planId: Id, key: string): Id {
  return `${planId}|${key}`
}

function isTicked(doc: Doc, planId: Id, key: string): boolean {
  return doc.groceryTicks[tickId(planId, key)]?.deleted === false
}

/** What a plan still needs: the ingredients of its dishes that are not cooked yet. */
export function groceryList(doc: Doc, planId: Id): GroceryLine[] {
  const lines = new Map<string, GroceryLine>()
  for (const dish of planDishes(doc, planId)) {
    const recipe = doc.recipes[dish.recipeId]
    if (!isToCook(dish) || recipe === undefined) continue

    for (const { name, amount } of recipe.ingredients) {
      const key = groceryKey(name)
      const line: GroceryLine = lines.get(key) ?? {
        key,
        name,
        amounts: [],
        recipeNames: [],
        ticked: isTicked(doc, planId, key),
      }
      if (amount !== null) line.amounts.push(amount)
      if (!line.recipeNames.includes(recipe.name)) line.recipeNames.push(recipe.name)
      lines.set(key, line)
    }
  }
  // Lines still to buy come first; each part runs from A to Z.
  return [...lines.values()].toSorted(
    (a, b) => Number(a.ticked) - Number(b.ticked) || a.key.localeCompare(b.key),
  )
}

/** Ticks or unticks a line of a plan's grocery list. */
export function setGroceryTick(planId: Id, key: string, ticked: boolean): Command {
  return (doc, ctx) => {
    if (isTicked(doc, planId, key) === ticked) return doc
    return putRow(doc, 'groceryTicks', {
      id: tickId(planId, key),
      updatedAt: ctx.stamp,
      deleted: !ticked,
      planId,
      key,
    })
  }
}
