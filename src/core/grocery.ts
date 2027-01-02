import { addAmounts } from './amounts'
import { isToCook } from './dishes'
import { live, planDishes, putRow } from './doc'
import type { Command, Doc, GroceryItem, Id } from './types'

/** One line of a plan's grocery list: an ingredient with the amounts its dishes ask for. */
export interface GroceryLine {
  /** Identifies the line within its plan. Pass it to setGroceryTick and setGroceryAtHome. */
  key: string
  /** The ingredient as it is spelled in the first dish that needs it. */
  name: string
  /**
   * The amounts the dishes give for it. Amounts in the same measure are added up ("5 cloves");
   * the others stand as written in the recipes.
   */
  amounts: string[]
  /** The recipes that need it, each named once. */
  recipeNames: string[]
  /** True when the line is off the "to buy" list: it was bought, or it is at home already. */
  ticked: boolean
  /** True when the line is off the list because it is at home already. */
  atHome: boolean
  /**
   * The recipes that need more of it than was bought: those of dishes chosen (or changed)
   * after the line was ticked as bought. While there are any, the line is back on "to buy".
   */
  neededFor: string[]
}

/** What makes two ingredients the same line: their name without capitals or extra spaces. */
export function groceryKey(name: string): string {
  // NFKC folds look-alike characters (full-width letters, "ﬁ") into their plain form.
  return name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
}

/** One row for each line (and each own item) of a plan, on every device. */
function lineId(planId: Id, key: string): Id {
  return `${planId}|${key}`
}

/** What a plan still needs: the ingredients of its dishes that are not cooked yet. */
export function groceryList(doc: Doc, planId: Id): GroceryLine[] {
  const lines = new Map<string, GroceryLine>()
  for (const dish of planDishes(doc, planId)) {
    const recipe = doc.recipes[dish.recipeId]
    if (!isToCook(dish) || recipe === undefined) continue

    for (const { name, amount } of recipe.ingredients) {
      const key = groceryKey(name)
      const tick = doc.groceryTicks[lineId(planId, key)]
      // A line nobody has touched in this plan starts at home when it usually is.
      const habit = doc.groceryHabits[key]
      const startsAtHome = tick === undefined && habit?.deleted === false && habit.usuallyAtHome
      const isTicked = startsAtHome || tick?.deleted === false
      const atHome = startsAtHome || (tick?.deleted === false && tick.atHome === true)
      const line: GroceryLine = lines.get(key) ?? {
        key,
        name,
        amounts: [],
        recipeNames: [],
        ticked: isTicked,
        atHome,
        neededFor: [],
      }
      if (amount !== null) line.amounts.push(amount)
      if (!line.recipeNames.includes(recipe.name)) line.recipeNames.push(recipe.name)
      // What is at home stays at home. What was bought covers the dishes known at that time.
      const needsMore = tick?.deleted === false && !atHome && dish.updatedAt > tick.updatedAt
      if (needsMore && !line.neededFor.includes(recipe.name)) {
        line.neededFor.push(recipe.name)
        line.ticked = false
      }
      lines.set(key, line)
    }
  }
  // Lines still to buy come first; each part runs from A to Z.
  return [...lines.values()]
    .map((line) => ({ ...line, amounts: addAmounts(line.amounts) }))
    .toSorted((a, b) => Number(a.ticked) - Number(b.ticked) || a.key.localeCompare(b.key))
}

type LineState = 'buy' | 'bought' | 'home'

/** Where a line stands now. A line no dish needs any more is as its tick was left. */
function lineState(doc: Doc, planId: Id, key: string): LineState {
  const line = groceryList(doc, planId).find((other) => other.key === key)
  const tick = doc.groceryTicks[lineId(planId, key)]
  if (line !== undefined) return !line.ticked ? 'buy' : line.atHome ? 'home' : 'bought'
  if (tick?.deleted !== false) return 'buy'
  return tick.atHome === true ? 'home' : 'bought'
}

function setLine(planId: Id, key: string, state: LineState): Command {
  return (doc, ctx) => {
    if (lineState(doc, planId, key) === state) return doc
    return putRow(doc, 'groceryTicks', {
      id: lineId(planId, key),
      updatedAt: ctx.stamp,
      deleted: state === 'buy',
      planId,
      key,
      ...(state === 'home' && { atHome: true as const }),
    })
  }
}

/** Ticks a line of a plan's grocery list as bought, or puts it back on "to buy". */
export function setGroceryTick(planId: Id, key: string, ticked: boolean): Command {
  return setLine(planId, key, ticked ? 'bought' : 'buy')
}

/** Marks a line as "have it at home", or puts it back on "to buy". */
export function setGroceryAtHome(planId: Id, key: string, atHome: boolean): Command {
  return setLine(planId, key, atHome ? 'home' : 'buy')
}

/** The user's own items on a plan's grocery list: those still to buy first, each part A to Z. */
export function groceryItems(doc: Doc, planId: Id): GroceryItem[] {
  return live(doc.groceryItems)
    .filter((item) => item.planId === planId)
    .toSorted((a, b) => Number(a.ticked) - Number(b.ticked) || a.name.localeCompare(b.name))
}

/**
 * Puts an item of the user's own on a plan's grocery list. An item that is on it already
 * changes nothing, and one that was removed comes back.
 */
export function addGroceryItem(planId: Id, name: string): Command {
  return (doc, ctx) => {
    const key = groceryKey(name)
    const id = lineId(planId, key)
    if (key === '' || doc.groceryItems[id]?.deleted === false) return doc
    return putRow(doc, 'groceryItems', {
      id,
      updatedAt: ctx.stamp,
      deleted: false,
      planId,
      name: name.trim(),
      ticked: false,
    })
  }
}

function changeItem(id: Id, change: Partial<GroceryItem>): Command {
  return (doc, ctx) => {
    const item = doc.groceryItems[id]
    if (item === undefined || item.deleted) return doc
    return putRow(doc, 'groceryItems', { ...item, ...change, updatedAt: ctx.stamp })
  }
}

/** Ticks or unticks one of the user's own items. */
export function setGroceryItemTick(id: Id, ticked: boolean): Command {
  return (doc, ctx) =>
    doc.groceryItems[id]?.ticked === ticked ? doc : changeItem(id, { ticked })(doc, ctx)
}

/** Takes one of the user's own items off the list. */
export function removeGroceryItem(id: Id): Command {
  return changeItem(id, { deleted: true })
}
