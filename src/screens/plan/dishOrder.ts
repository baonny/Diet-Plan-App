import { isToCook } from '../../core/dishes'
import { planDishes } from '../../core/doc'
import { proteinName } from '../../core/proteins'
import type { Dish, Doc, Id } from '../../core/types'

/** The two lists a plan shows its dishes in. */
export type Place = 'toCook' | 'done'
export type DishesByPlace = Record<Place, Dish[]>

export function placeOf(dish: Dish): Place {
  return isToCook(dish) ? 'toCook' : 'done'
}

/** A recipe's name. After a sync the recipe itself can be missing on this device. */
export function recipeName(doc: Doc, recipeId: Id): string {
  return doc.recipes[recipeId]?.name ?? 'Unknown recipe'
}

/**
 * A plan's dishes in the order the plan shows them: the ones to cook by main protein and then
 * by name, the done ones latest first and then by name.
 */
export function dishesByPlace(doc: Doc, planId: Id): DishesByPlace {
  const protein = (dish: Dish) => {
    const recipe = doc.recipes[dish.recipeId]
    return recipe === undefined ? '' : proteinName(doc, recipe.mainProteinId)
  }
  const name = (dish: Dish) => recipeName(doc, dish.recipeId)
  const day = (dish: Dish) => dish.outcome?.on ?? ''
  // The id settles a tie, so two dishes of one recipe never swap places.
  const byName = (a: Dish, b: Dish) => name(a).localeCompare(name(b)) || a.id.localeCompare(b.id)

  const dishes = planDishes(doc, planId)
  return {
    toCook: dishes
      .filter(isToCook)
      .toSorted((a, b) => protein(a).localeCompare(protein(b)) || byName(a, b)),
    done: dishes
      .filter((dish) => !isToCook(dish))
      .toSorted((a, b) => day(b).localeCompare(day(a)) || byName(a, b)),
  }
}

/** The lists in the order `before` had them, with each dish as it is in `doc` now. */
export function listsAsOf(before: Doc, doc: Doc, planId: Id): DishesByPlace {
  const now = new Map(planDishes(doc, planId).map((dish) => [dish.id, dish]))
  const current = (dishes: Dish[]) => dishes.flatMap((dish) => now.get(dish.id) ?? [])
  const was = dishesByPlace(before, planId)
  return { toCook: current(was.toCook), done: current(was.done) }
}

const PLACES = ['toCook', 'done'] as const

/** The rows that are shown in one list but belong in the other, so they are about to move. */
export function leaving(lists: DishesByPlace): Dish[] {
  return PLACES.flatMap((place) => lists[place].filter((dish) => placeOf(dish) !== place))
}

/**
 * Where the keyboard focus goes when every row moves to the list it belongs in and that takes
 * the row of `dishId` away: the next row that stays in its list, else the one before it, else
 * the list the row moves to (its heading). Null when the row stays where it is.
 */
export function focusAfterMove(lists: DishesByPlace, dishId: Id): Dish | Place | null {
  for (const place of PLACES) {
    const rows = lists[place]
    const at = rows.findIndex((dish) => dish.id === dishId)
    const row = rows[at]
    if (row === undefined || placeOf(row) === place) continue
    const stays = (dish: Dish) => placeOf(dish) === place
    return rows.slice(at + 1).find(stays) ?? rows.slice(0, at).findLast(stays) ?? placeOf(row)
  }
  return null
}
