import { ago, isDay } from './dates'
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

function addDish(
  doc: Doc,
  ctx: Ctx,
  planId: Id,
  groupId: Id,
  recipeId: Id,
  outcome: Outcome | null = null,
): Doc {
  return putRow(doc, 'dishes', {
    id: ctx.newId(),
    updatedAt: ctx.stamp,
    deleted: false,
    planId,
    recipeId,
    groupId,
    outcome,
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
 * The half of the recipes that was not cooked for the longest, never cooked first. Recipes
 * last cooked on the same day stay together, so this can be more than half, in the order given.
 */
function longestSinceCooked(cooked: Map<Id, IsoDate[]>, recipes: Recipe[]): Recipe[] {
  const last = (recipe: Recipe) => cooked.get(recipe.id)?.[0] ?? ''
  const latestAllowed = recipes.map(last).toSorted()[Math.ceil(recipes.length / 2) - 1]
  return recipes.filter((recipe) => latestAllowed !== undefined && last(recipe) <= latestAllowed)
}

/**
 * Fills the group's free slots with random recipes. Each slot goes to one of the recipes the
 * plan holds the fewest times, so recipes not in the plan yet come first and repeats are spread
 * evenly; of those, to one that was not cooked for the longest. `random` works like
 * Math.random: a number from 0 up to, but not including, 1.
 */
export function surpriseMe(planId: Id, groupId: Id, random: () => number): Command {
  return (doc, ctx) => {
    const group = findGroup(doc, planId, groupId)
    if (group === undefined) return doc
    const candidates = pickableRecipes(doc, group)
    const cooked = cookedDaysByRecipe(doc)
    let next = doc
    for (let free = freeSlots(doc, planId, group); free > 0; free--) {
      const choices = longestSinceCooked(cooked, leastUsed(next, planId, candidates))
      const recipe = choices[Math.floor(random() * choices.length)]
      // No recipe fits this group.
      if (recipe === undefined) break
      next = addDish(next, ctx, planId, groupId, recipe.id)
    }
    return next
  }
}

/** "Surprise me" for every group of the plan, one after the other. */
export function surpriseAll(planId: Id, random: () => number): Command {
  return (doc, ctx) =>
    (doc.plans[planId]?.groups ?? []).reduce(
      (next, group) => surpriseMe(planId, group.id, random)(next, ctx),
      doc,
    )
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

/**
 * Drops the dish for a meal out, a takeout or a night with no dinner. The day counts as done.
 * `what` is what was eaten instead, in the user's words; it may be left empty.
 */
export function ateOut(dishId: Id, what: string): Command {
  return (doc, ctx) => {
    const dish = doc.dishes[dishId]
    if (dish === undefined || !isToCook(dish)) return doc
    return setOutcome(doc, ctx, dish, { kind: 'ateOut', on: ctx.today, what: what.trim() || null })
  }
}

/** The recipe when it is still in use, so it can be chosen. */
function usableRecipe(doc: Doc, recipeId: Id): Recipe | undefined {
  const recipe = doc.recipes[recipeId]
  return recipe?.deleted === false ? recipe : undefined
}

/**
 * "Cooked something else": the recipe was cooked today in place of the dish that waited.
 * The dish remembers what was planned, so the plan can say what changed and
 * clearOutcome can bring the planned dish back.
 */
export function cookedInstead(dishId: Id, recipeId: Id): Command {
  return (doc, ctx) => {
    const dish = doc.dishes[dishId]
    if (dish === undefined || !isToCook(dish) || !usableRecipe(doc, recipeId)) return doc
    if (recipeId === dish.recipeId) return markCooked(dishId)(doc, ctx)
    const outcome: Outcome = { kind: 'cooked', on: ctx.today, insteadOf: dish.recipeId }
    return putRow(doc, 'dishes', { ...dish, recipeId, outcome, updatedAt: ctx.stamp })
  }
}

/** The groups of the plan that can take one more dish. */
export function freeGroups(doc: Doc, planId: Id): Group[] {
  const groups = doc.plans[planId]?.groups ?? []
  return groups.filter((group) => freeSlots(doc, planId, group) > 0)
}

/**
 * "Cooked something else" with no dish to replace: the recipe was cooked today and takes a
 * free place of the group, whether or not the group asks for its protein.
 */
export function cookedInFreePlace(planId: Id, groupId: Id, recipeId: Id): Command {
  return (doc, ctx) => {
    const group = findGroup(doc, planId, groupId)
    if (group === undefined || freeSlots(doc, planId, group) <= 0) return doc
    if (!usableRecipe(doc, recipeId)) return doc
    return addDish(doc, ctx, planId, groupId, recipeId, { kind: 'cooked', on: ctx.today })
  }
}

/**
 * The recipes a waiting dish can be swapped for: those its group allows (for a dish outside
 * the groups, those with the same main protein), without the dish's own recipe, by name.
 */
export function swapChoices(doc: Doc, dish: Dish): Recipe[] {
  const group = dish.groupId === null ? undefined : findGroup(doc, dish.planId, dish.groupId)
  const proteinIds = group?.proteinIds ?? [doc.recipes[dish.recipeId]?.mainProteinId]
  return live(doc.recipes)
    .filter((recipe) => recipe.id !== dish.recipeId && proteinIds.includes(recipe.mainProteinId))
    .toSorted((a, b) => a.name.localeCompare(b.name))
}

/** Puts another recipe in the place of a waiting dish. Only a recipe from swapChoices is taken. */
export function swapDish(dishId: Id, recipeId: Id): Command {
  return (doc, ctx) => {
    const dish = doc.dishes[dishId]
    if (dish === undefined || !isToCook(dish)) return doc
    if (!swapChoices(doc, dish).some((recipe) => recipe.id === recipeId)) return doc
    return putRow(doc, 'dishes', { ...dish, recipeId, updatedAt: ctx.stamp })
  }
}

/**
 * Undoes markCooked, swapForLeftovers, ateOut and cookedInstead: the dish waits to be cooked
 * again. After cookedInstead it is the dish that was planned that waits.
 */
export function clearOutcome(dishId: Id): Command {
  return (doc, ctx) => {
    const dish = doc.dishes[dishId]
    if (dish === undefined || dish.deleted || dish.outcome === null) return doc
    const planned = dish.outcome.kind === 'cooked' ? dish.outcome.insteadOf : undefined
    return setOutcome(doc, ctx, { ...dish, recipeId: planned ?? dish.recipeId }, null)
  }
}

/**
 * Moves a done dish (cooked, leftovers, ate out) to the day it really happened.
 * A day that has not come yet is not taken.
 */
export function setOutcomeDay(dishId: Id, on: IsoDate): Command {
  return (doc, ctx) => {
    const dish = doc.dishes[dishId]
    if (dish === undefined || dish.deleted || dish.outcome === null) return doc
    if (!isDay(on) || on > ctx.today || on === dish.outcome.on) return doc
    return setOutcome(doc, ctx, dish, { ...dish.outcome, on })
  }
}

/**
 * The days each recipe was cooked, latest first. Only dishes that are still in a plan count,
 * and only plans that have not been removed. Eating leftovers is not cooking.
 */
function cookedDaysByRecipe(doc: Doc): Map<Id, IsoDate[]> {
  const days = new Map<Id, IsoDate[]>()
  for (const { planId, recipeId, outcome } of live(doc.dishes)) {
    if (outcome?.kind !== 'cooked' || doc.plans[planId]?.deleted !== false) continue
    days.set(recipeId, [...(days.get(recipeId) ?? []), outcome.on])
  }
  // Days are written year-month-day, so the later day is also the later text.
  for (const [recipeId, list] of days) days.set(recipeId, list.toSorted().toReversed())
  return days
}

/** Every day the recipe was cooked, latest first. A day it was cooked twice is listed twice. */
export function cookedDays(doc: Doc, recipeId: Id): IsoDate[] {
  return cookedDaysByRecipe(doc).get(recipeId) ?? []
}

/** The day the recipe was last cooked, or null when it never was. */
export function lastCooked(doc: Doc, recipeId: Id): IsoDate | null {
  return cookedDays(doc, recipeId)[0] ?? null
}

/** The line shown under a recipe: "Not cooked yet", "Cooked today" or "Last cooked 3 weeks ago". */
export function lastCookedHint(doc: Doc, recipeId: Id, today: IsoDate): string {
  const day = lastCooked(doc, recipeId)
  if (day === null) return 'Not cooked yet'
  return day >= today ? 'Cooked today' : `Last cooked ${ago(day, today)}`
}

/** A to Z, longest since cooked (never cooked first), or most cooked. */
export type RecipeOrder = 'name' | 'longest' | 'most'

/** Sorts recipes in the order asked for. Recipes that tie go from A to Z. */
export function byRecipeOrder(doc: Doc, order: RecipeOrder): (a: Recipe, b: Recipe) => number {
  const cooked = cookedDaysByRecipe(doc)
  const last = (recipe: Recipe) => cooked.get(recipe.id)?.[0] ?? ''
  const times = (recipe: Recipe) => cooked.get(recipe.id)?.length ?? 0
  return (a, b) => {
    const first =
      order === 'longest'
        ? last(a).localeCompare(last(b))
        : order === 'most'
          ? times(b) - times(a)
          : 0
    return first || a.name.localeCompare(b.name)
  }
}

/**
 * The recipes leftovers can come from: the ones cooked most recently, latest first.
 * A recipe that was removed after it was cooked is still offered.
 */
export function leftoverSources(doc: Doc): Recipe[] {
  return [...cookedDaysByRecipe(doc)]
    .flatMap(([recipeId, [day]]) => {
      const recipe = doc.recipes[recipeId]
      return recipe === undefined || day === undefined ? [] : [{ recipe, day }]
    })
    .toSorted((a, b) => b.day.localeCompare(a.day) || a.recipe.name.localeCompare(b.recipe.name))
    .slice(0, MAX_LEFTOVER_SOURCES)
    .map(({ recipe }) => recipe)
}
