import { ago } from './dates'
import { live, planDishes, putRow } from './doc'
import type { Command, Ctx, Dish, Doc, Group, Id, IsoDate, Outcome, Recipe } from './types'

const MAX_LEFTOVER_SOURCES = 12

/** True while a dish waits to be cooked: not removed, not ticked off, not swapped for leftovers. */
export function isToCook(dish: Dish): boolean {
  return !dish.deleted && dish.outcome === null
}

/** The dishes picked for one protein group of a plan. */
export function groupDishes(doc: Doc, planId: Id, groupId: Id): Dish[] {
  return planDishes(doc, planId).filter((dish) => dish.groupId === groupId)
}

/** The dishes a plan took over from an earlier plan that fit none of its protein groups. */
export function carriedDishes(doc: Doc, planId: Id): Dish[] {
  return planDishes(doc, planId).filter((dish) => dish.groupId === null)
}

/** How many more dishes the group can take. Below zero when a sync left it with too many. */
export function freeSlots(doc: Doc, planId: Id, group: Group): number {
  return group.count - groupDishes(doc, planId, group.id).length
}

/** The recipes that can fill the group: those whose main protein it allows, sorted by name. */
export function pickableRecipes(doc: Doc, group: Group): Recipe[] {
  return live(doc.recipes)
    .filter((recipe) => group.proteinIds.includes(recipe.mainProteinId))
    .toSorted((a, b) => a.name.localeCompare(b.name))
}

/** One card on the "choose your food" screen. */
export interface Choice {
  recipe: Recipe
  /** How many times the group holds the recipe. */
  picked: number
  /** How many of those are cooked or swapped for leftovers, so they cannot be taken off. */
  done: number
  /** False for a recipe that is only listed because it is already picked (removed, or moved to another protein). */
  canAdd: boolean
}

/**
 * Everything the group's section shows: the recipes that fit, plus any recipe already picked
 * there that no longer fits, so every pick can still be taken off.
 */
export function groupChoices(doc: Doc, planId: Id, group: Group): Choice[] {
  const dishes = groupDishes(doc, planId, group.id)
  const fitting = pickableRecipes(doc, group)
  const pickedOnly = [...new Set(dishes.map((dish) => dish.recipeId))]
    .filter((recipeId) => !fitting.some((recipe) => recipe.id === recipeId))
    .flatMap((recipeId) => doc.recipes[recipeId] ?? [])
  return [...fitting, ...pickedOnly]
    .toSorted((a, b) => a.name.localeCompare(b.name))
    .map((recipe) => {
      const mine = dishes.filter((dish) => dish.recipeId === recipe.id)
      return {
        recipe,
        picked: mine.length,
        done: mine.filter((dish) => !isToCook(dish)).length,
        canAdd: fitting.includes(recipe),
      }
    })
}

/** How many times the group holds the recipe. */
export function pickCount(doc: Doc, planId: Id, groupId: Id, recipeId: Id): number {
  return groupDishes(doc, planId, groupId).filter((dish) => dish.recipeId === recipeId).length
}

function findGroup(doc: Doc, planId: Id, groupId: Id): Group | undefined {
  return doc.plans[planId]?.groups.find((group) => group.id === groupId)
}

function addDish(doc: Doc, ctx: Ctx, planId: Id, groupId: Id, recipeId: Id): Doc {
  return putRow(doc, 'dishes', {
    id: ctx.newId(),
    updatedAt: ctx.stamp,
    deleted: false,
    planId,
    recipeId,
    groupId,
    outcome: null,
  })
}

/** Adds the recipe to the group, when the group has a free slot and allows the recipe. */
export function pickDish(planId: Id, groupId: Id, recipeId: Id): Command {
  return (doc, ctx) => {
    const group = findGroup(doc, planId, groupId)
    if (group === undefined || freeSlots(doc, planId, group) <= 0) return doc
    if (!pickableRecipes(doc, group).some((recipe) => recipe.id === recipeId)) return doc
    return addDish(doc, ctx, planId, groupId, recipeId)
  }
}

/** Takes one dish of the recipe back out of the group. A cooked or swapped dish stays. */
export function unpickDish(planId: Id, groupId: Id, recipeId: Id): Command {
  return (doc, ctx) => {
    const [latest] = groupDishes(doc, planId, groupId)
      .filter((dish) => dish.recipeId === recipeId && isToCook(dish))
      .toSorted((a, b) => b.updatedAt - a.updatedAt)
    if (latest === undefined) return doc
    return putRow(doc, 'dishes', { ...latest, deleted: true, updatedAt: ctx.stamp })
  }
}

/** The recipes the plan holds the fewest times. */
function leastUsed(doc: Doc, planId: Id, recipes: Recipe[]): Recipe[] {
  const dishes = planDishes(doc, planId)
  const uses = (recipe: Recipe) => dishes.filter((dish) => dish.recipeId === recipe.id).length
  const fewest = Math.min(...recipes.map(uses))
  return recipes.filter((recipe) => uses(recipe) === fewest)
}

/**
 * Fills the group's free slots with random recipes. Each slot goes to one of the recipes the
 * plan holds the fewest times, so recipes not in the plan yet come first and repeats are spread
 * evenly. `random` works like Math.random: a number from 0 up to, but not including, 1.
 */
export function surpriseMe(planId: Id, groupId: Id, random: () => number): Command {
  return (doc, ctx) => {
    const group = findGroup(doc, planId, groupId)
    if (group === undefined) return doc
    const candidates = pickableRecipes(doc, group)
    let next = doc
    for (let free = freeSlots(doc, planId, group); free > 0; free--) {
      const choices = leastUsed(next, planId, candidates)
      const recipe = choices[Math.floor(random() * choices.length)]
      // No recipe fits this group.
      if (recipe === undefined) break
      next = addDish(next, ctx, planId, groupId, recipe.id)
    }
    return next
  }
}

function setOutcome(doc: Doc, ctx: Ctx, dish: Dish, outcome: Outcome | null): Doc {
  return putRow(doc, 'dishes', { ...dish, outcome, updatedAt: ctx.stamp })
}

/** Ticks the dish off as cooked today. */
export function markCooked(dishId: Id): Command {
  return (doc, ctx) => {
    const dish = doc.dishes[dishId]
    if (dish === undefined || !isToCook(dish)) return doc
    return setOutcome(doc, ctx, dish, { kind: 'cooked', on: ctx.today })
  }
}

/** Drops the dish because leftovers of `fromRecipeId` were eaten instead. */
export function swapForLeftovers(dishId: Id, fromRecipeId: Id): Command {
  return (doc, ctx) => {
    const dish = doc.dishes[dishId]
    if (dish === undefined || !isToCook(dish) || doc.recipes[fromRecipeId] === undefined) return doc
    return setOutcome(doc, ctx, dish, { kind: 'leftovers', on: ctx.today, fromRecipeId })
  }
}

/** Undoes markCooked or swapForLeftovers: the dish waits to be cooked again. */
export function clearOutcome(dishId: Id): Command {
  return (doc, ctx) => {
    const dish = doc.dishes[dishId]
    if (dish === undefined || dish.deleted || dish.outcome === null) return doc
    return setOutcome(doc, ctx, dish, null)
  }
}

/**
 * The day each recipe was last cooked. Only dishes that are still in a plan count, and only
 * plans that have not been removed. Eating leftovers is not cooking.
 */
function lastCookedDays(doc: Doc): Map<Id, IsoDate> {
  const days = new Map<Id, IsoDate>()
  for (const { planId, recipeId, outcome } of live(doc.dishes)) {
    if (outcome?.kind !== 'cooked' || doc.plans[planId]?.deleted !== false) continue
    const latest = days.get(recipeId)
    // Days are written year-month-day, so the later day is also the later text.
    if (latest === undefined || outcome.on > latest) days.set(recipeId, outcome.on)
  }
  return days
}

/** The day the recipe was last cooked, or null when it never was. */
export function lastCooked(doc: Doc, recipeId: Id): IsoDate | null {
  return lastCookedDays(doc).get(recipeId) ?? null
}

/** The line shown under a recipe: "Not cooked yet", "Cooked today" or "Last cooked 3 weeks ago". */
export function lastCookedHint(doc: Doc, recipeId: Id, today: IsoDate): string {
  const day = lastCooked(doc, recipeId)
  if (day === null) return 'Not cooked yet'
  return day >= today ? 'Cooked today' : `Last cooked ${ago(day, today)}`
}

/**
 * The recipes leftovers can come from: the ones cooked most recently, latest first.
 * A recipe that was removed after it was cooked is still offered.
 */
export function leftoverSources(doc: Doc): Recipe[] {
  return [...lastCookedDays(doc)]
    .flatMap(([recipeId, day]) => {
      const recipe = doc.recipes[recipeId]
      return recipe === undefined ? [] : [{ recipe, day }]
    })
    .toSorted((a, b) => b.day.localeCompare(a.day) || a.recipe.name.localeCompare(b.recipe.name))
    .slice(0, MAX_LEFTOVER_SOURCES)
    .map(({ recipe }) => recipe)
}
