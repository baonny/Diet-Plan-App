import { live, putRow } from './doc'
import { groceryKey } from './grocery'
import type { Command, Doc, GroceryHabit } from './types'

/** Ready-made suggestions for things most kitchens always have. */
export const AT_HOME_BANK = [
  'Salt',
  'Black pepper',
  'Sugar',
  'Cooking oil',
  'Olive oil',
  'Sesame oil',
  'Soy sauce',
  'Vinegar',
  'Flour',
  'Corn starch',
  'Butter',
  'Rice',
  'Water',
]

/** What is set for an ingredient. Nothing set reads as: not usually at home, bought anywhere. */
export function groceryHabit(doc: Doc, name: string): Pick<GroceryHabit, 'usuallyAtHome' | 'shop'> {
  const habit = doc.groceryHabits[groceryKey(name)]
  return habit === undefined || habit.deleted ? { usuallyAtHome: false, shop: null } : habit
}

/** Every ingredient with something set, A to Z. */
export function groceryHabits(doc: Doc): GroceryHabit[] {
  return live(doc.groceryHabits).toSorted((a, b) => a.id.localeCompare(b.id))
}

/** The shops in use, each once, A to Z. */
export function shops(doc: Doc): string[] {
  const names = groceryHabits(doc).flatMap((habit) => (habit.shop === null ? [] : [habit.shop]))
  return [...new Set(names)].toSorted((a, b) => groceryKey(a).localeCompare(groceryKey(b)))
}

/** The bank's suggestions that are not marked as usually at home yet. */
export function suggestedAtHome(doc: Doc): string[] {
  return AT_HOME_BANK.filter((name) => !groceryHabit(doc, name).usuallyAtHome)
}

function change(
  name: string,
  next: Partial<Pick<GroceryHabit, 'usuallyAtHome' | 'shop'>>,
): Command {
  return (doc, ctx) => {
    const id = groceryKey(name)
    if (id === '') return doc
    const now = groceryHabit(doc, name)
    const { usuallyAtHome, shop } = { ...now, ...next }
    if (usuallyAtHome === now.usuallyAtHome && shop === now.shop) return doc
    return putRow(doc, 'groceryHabits', {
      id,
      updatedAt: ctx.stamp,
      // Nothing set any more: the row goes, and the ingredient is like any other again.
      deleted: !usuallyAtHome && shop === null,
      name: doc.groceryHabits[id]?.name ?? name.trim(),
      usuallyAtHome,
      shop,
    })
  }
}

/** Says an ingredient is usually in the house, or no longer is. */
export function setUsuallyAtHome(name: string, usuallyAtHome: boolean): Command {
  return change(name, { usuallyAtHome })
}

/**
 * Sets the shop an ingredient is usually bought at; null or an empty name clears it. A shop
 * that is in use already keeps the spelling it has, so "costco" joins "Costco".
 */
export function setUsualShop(name: string, shop: string | null): Command {
  return (doc, ctx) => {
    const typed = shop?.trim() ?? ''
    const known = shops(doc).find((other) => groceryKey(other) === groceryKey(typed))
    return change(name, { shop: typed === '' ? null : (known ?? typed) })(doc, ctx)
  }
}

/**
 * Gives a shop another name, for everything bought there. A name another shop has already
 * moves it all to that shop.
 */
export function renameShop(from: string, to: string): Command {
  return (doc, ctx) => {
    const typed = to.trim()
    const known = shops(doc).find(
      (other) => other !== from && groceryKey(other) === groceryKey(typed),
    )
    const name = known ?? typed
    if (name === '' || name === from) return doc
    return groceryHabits(doc)
      .filter((habit) => habit.shop === from)
      .reduce(
        (next, habit) =>
          putRow(next, 'groceryHabits', { ...habit, shop: name, updatedAt: ctx.stamp }),
        doc,
      )
  }
}
