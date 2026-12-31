import * as v from 'valibot'
import { addDays, formatRange, planDays, planEnd } from './dates'
import { carriedDishes, freeSlots, groupDishes, isToCook } from './dishes'
import { isGone, live, planDishes, putRow } from './doc'
import {
  PlanSchema,
  type Command,
  type Ctx,
  type Dish,
  type Doc,
  type Group,
  type Id,
  type IsoDate,
  type Outcome,
  type Plan,
  type PlanKind,
  type Recipe,
} from './types'

export interface ProteinCount {
  proteinId: Id
  count: number
}

/** What eating something other than planned added up to during a plan, protein by protein. */
export interface LeftoversNote {
  /** Proteins eaten more often than planned. */
  extra: ProteinCount[]
  /** Proteins eaten less often than planned. */
  missed: ProteinCount[]
}

export interface PlanProgress {
  days: number
  picked: number
  cooked: number
  leftovers: number
  /** Days with a meal out, a takeout or no dinner. They count as done, like the two above. */
  ateOut: number
  toCook: number
}

/** A group in words: "Chicken", or "Chicken or Tofu or Fish" for an either-or group. */
export function groupLabel(doc: Doc, group: Group): string {
  return group.proteinIds.map((id) => doc.proteins[id]?.name ?? 'Unknown').join(' or ')
}

/** How many dishes the plan holds: one for each of its days. */
export function planLength(plan: Plan): number {
  return planDays(plan.kind, plan.startDate)
}

export function planLastDay(plan: Plan): IsoDate {
  return planEnd(plan.kind, plan.startDate)
}

/**
 * The plan's dates, like "4–10 Jan". Given today, a plan with no day in this year also names
 * its year: "4–10 Jan 2026".
 */
export function planLabel(plan: Plan, today?: IsoDate): string {
  const lastDay = planLastDay(plan)
  const range = formatRange(plan.startDate, lastDay)
  if (today === undefined) return range
  const yearOf = (day: IsoDate) => day.slice(0, 4)
  const inThisYear = [plan.startDate, lastDay].some((day) => yearOf(day) === yearOf(today))
  return inThisYear ? range : `${range} ${yearOf(lastDay)}`
}

/** The plan with this id, deleted or not. The id comes from the address, so it can be any text. */
export function findPlan(doc: Doc, id: Id | undefined): Plan | undefined {
  return Object.values(doc.plans).find((plan) => plan.id === id)
}

// Days are written year-month-day, so they compare correctly as plain text.

/** The plans that have not been removed, latest start date first. */
export function plansNewestFirst(doc: Doc): Plan[] {
  return live(doc.plans).toSorted(
    (a, b) => b.startDate.localeCompare(a.startDate) || b.updatedAt - a.updatedAt,
  )
}

/** The plans that start on or before a day, latest first. */
function plansStartedBy(doc: Doc, day: IsoDate): Plan[] {
  return plansNewestFirst(doc).filter((plan) => plan.startDate <= day)
}

/** The plan in use today. When plans overlap, the one that started most recently. */
export function currentPlan(doc: Doc, today: IsoDate): Plan | null {
  return plansStartedBy(doc, today).find((plan) => today <= planLastDay(plan)) ?? null
}

/** Of these plans, the one whose last day is latest. Of several, the first in the list. */
function lastToEnd(plans: Plan[]): Plan | null {
  return plans.reduce<Plan | null>(
    (latest, plan) => (latest === null || planLastDay(plan) > planLastDay(latest) ? plan : latest),
    null,
  )
}

/**
 * The plan the home screen and the grocery tab show: the one in use today, else the next one
 * to start, else the one that ended last.
 */
export function homePlan(doc: Doc, today: IsoDate): Plan | null {
  const plans = plansNewestFirst(doc)
  const upcoming = plans.filter((plan) => plan.startDate > today)
  return currentPlan(doc, today) ?? upcoming.at(-1) ?? lastToEnd(plans)
}

export function hasEnded(plan: Plan, today: IsoDate): boolean {
  return planLastDay(plan) < today
}

/**
 * The plan a new plan follows on from: of those that start on or before `startDate`, the one
 * that ends last.
 */
export function previousPlan(doc: Doc, startDate: IsoDate): Plan | null {
  return lastToEnd(plansStartedBy(doc, startDate))
}

/**
 * The plan whose uncooked dishes a new plan can take over: the one it follows on from, as long
 * as that plan has already started. A plan that has not begun has nothing "never cooked" yet.
 */
export function carrySource(doc: Doc, startDate: IsoDate, today: IsoDate): Plan | null {
  const previous = previousPlan(doc, startDate)
  return previous !== null && previous.startDate <= today ? previous : null
}

/** The day after the last planned day, or today when nothing is planned from today on. */
export function defaultStartDate(doc: Doc, today: IsoDate): IsoDate {
  return live(doc.plans)
    .map((plan) => addDays(planLastDay(plan), 1))
    .reduce((latest, day) => (day > latest ? day : latest), today)
}

/** The plan's dishes that still wait to be cooked. */
export function uncookedDishes(doc: Doc, planId: Id): Dish[] {
  return planDishes(doc, planId).filter(isToCook)
}

/** The group that allows the protein and the fewest other proteins. Of several, the first. */
function mostSpecific(groups: Group[], proteinId: Id | undefined): Group | undefined {
  return groups
    .filter((group) => proteinId !== undefined && group.proteinIds.includes(proteinId))
    .toSorted((a, b) => a.proteinIds.length - b.proteinIds.length)[0]
}

/** One day more (or less) for one of the groups. */
function addDay(groups: Group[], to: Group | undefined, days: 1 | -1): Group[] {
  return groups.map((group) => (group === to ? { ...group, count: group.count + days } : group))
}

/**
 * The protein counts a new plan starts with: those of the last plan of the same kind, or of
 * the last plan of any kind. Each dish carried over into the new plan takes one day off the
 * most specific group for its protein that has a day left; createPlan gives that day back when
 * it puts the dish there. A group can end up with no days, and a dish no group has a day for
 * changes nothing.
 */
export function suggestedGroups(
  doc: Doc,
  kind: PlanKind,
  startDate: IsoDate,
  carriedDishIds: Id[],
  newId: () => Id,
): Group[] {
  const earlier = plansStartedBy(doc, startDate)
  const lastPlan = earlier.find((plan) => plan.kind === kind) ?? earlier[0]
  const groups = (lastPlan?.groups ?? [])
    .map((group) => ({
      ...group,
      proteinIds: group.proteinIds.filter((id) => doc.proteins[id]?.deleted === false),
    }))
    .filter((group) => group.proteinIds.length > 0)
  const carriedProteins = carriedDishIds.flatMap((dishId) => {
    const dish = doc.dishes[dishId]
    const recipe = dish && doc.recipes[dish.recipeId]
    return recipe ? [recipe.mainProteinId] : []
  })
  return carriedProteins
    .reduce(
      (lowered, proteinId) =>
        addDay(
          lowered,
          mostSpecific(
            lowered.filter((group) => group.count > 0),
            proteinId,
          ),
          -1,
        ),
      groups,
    )
    .map((group) => ({ ...group, id: newId() }))
}

/** The plan that starts next after this one, or null when none does. */
export function nextPlan(doc: Doc, plan: Plan): Plan | null {
  return plansNewestFirst(doc).findLast((other) => other.startDate > plan.startDate) ?? null
}

/** The plans "Add to plan" looks at: the one in use today, then the next one to start. */
export function plansToAddTo(doc: Doc, today: IsoDate): Plan[] {
  const upcoming = plansNewestFirst(doc).findLast((plan) => plan.startDate > today)
  return [currentPlan(doc, today), upcoming].flatMap((plan) => plan ?? [])
}

/** A place a recipe can go to: a plan, and the group of it that takes the recipe. */
export interface PlanPlace {
  plan: Plan
  group: Group
}

/**
 * Where "Add to plan" can put a recipe: in the plan in use today and in the next one to start,
 * each as far as it has a group for the recipe's protein with a day free. No place means there
 * is no free day; two places mean the user has to say which plan. Save with pickDish.
 */
export function placesFor(doc: Doc, recipe: Recipe, today: IsoDate): PlanPlace[] {
  if (recipe.deleted) return []
  return plansToAddTo(doc, today).flatMap((plan) => {
    const free = plan.groups.filter((group) => freeSlots(doc, plan.id, group) > 0)
    const group = mostSpecific(free, recipe.mainProteinId)
    return group === undefined ? [] : [{ plan, group }]
  })
}

/** Days still to hand out to protein groups. 0 means ready; below 0 means too many. */
export function daysLeft(
  kind: PlanKind,
  startDate: IsoDate,
  groups: Group[],
  carriedCount: number,
): number {
  const planned = groups.reduce((sum, group) => sum + group.count, 0)
  return planDays(kind, startDate) - planned - carriedCount
}

/** Changes each listed dish that still waits to be cooked. Other ids are skipped. */
function changeToCook(doc: Doc, ctx: Ctx, dishIds: Id[], change: Partial<Dish>): Doc {
  return dishIds.reduce((next, dishId) => {
    const dish = next.dishes[dishId]
    if (dish === undefined || !isToCook(dish)) return next
    return putRow(next, 'dishes', { ...dish, ...change, updatedAt: ctx.stamp })
  }, doc)
}

/**
 * Saves a new plan. Each dish in `carryOver` that still waits to be cooked moves into it, into
 * the group for its protein, which gets one more day for it. A dish that fits no group stays
 * outside the groups and uses a day by itself. Dishes in `drop` are removed.
 *
 * `groups` may hold groups with no days: one that gets no dish is left out. Nothing is saved
 * when the days and the moved dishes do not add up to the plan's length, or when the plan
 * breaks the data shapes (a group with no protein, say).
 */
export function createPlan(args: {
  id: Id
  kind: PlanKind
  startDate: IsoDate
  groups: Group[]
  carryOver: Id[]
  drop: Id[]
}): Command {
  const { id, kind, startDate, carryOver, drop } = args
  return (doc, ctx) => {
    let { groups } = args
    let outsideGroups = 0
    let next = doc
    for (const dishId of carryOver) {
      const dish = doc.dishes[dishId]
      if (dish === undefined || !isToCook(dish)) continue
      const group = mostSpecific(groups, doc.recipes[dish.recipeId]?.mainProteinId)
      if (group === undefined) outsideGroups++
      groups = addDay(groups, group, 1)
      const moved: Dish = {
        ...dish,
        planId: id,
        groupId: group?.id ?? null,
        carriedFrom: { planId: dish.planId, groupId: dish.groupId },
        updatedAt: ctx.stamp,
      }
      next = putRow(next, 'dishes', moved)
    }
    groups = groups.filter((group) => group.count !== 0)

    const plan: Plan = { id, updatedAt: ctx.stamp, deleted: false, kind, startDate, groups }
    // Sync stops for good on data it cannot read back, so such a plan must never get in.
    if (!v.is(PlanSchema, plan)) return doc
    if (daysLeft(kind, startDate, groups, outsideGroups) !== 0) return doc
    return changeToCook(putRow(next, 'plans', plan), ctx, drop, { deleted: true })
  }
}

/**
 * True when the plan can be changed to these groups: the days still add up to its length, the
 * groups are told apart by their ids, and every group that holds dishes is still there, with
 * the same proteins and at least as many days as it holds dishes.
 */
export function canChangeGroups(doc: Doc, plan: Plan, groups: Group[]): boolean {
  const outsideGroups = carriedDishes(doc, plan.id).length
  if (daysLeft(plan.kind, plan.startDate, groups, outsideGroups) !== 0) return false
  if (new Set(groups.map((group) => group.id)).size !== groups.length) return false
  return plan.groups.every((before) => {
    const held = groupDishes(doc, plan.id, before.id).length
    const after = groups.find((group) => group.id === before.id)
    if (after === undefined) return held === 0
    return (
      after.count >= held &&
      after.proteinIds.toSorted().join() === before.proteinIds.toSorted().join()
    )
  })
}

/**
 * Changes a plan after it was made: days move between its groups and groups can be added.
 * A group left with no days goes. Nothing is saved unless canChangeGroups allows it.
 */
export function changePlanGroups(planId: Id, groups: Group[]): Command {
  return (doc, ctx) => {
    const plan = doc.plans[planId]
    if (plan === undefined || plan.deleted) return doc
    const changed: Plan = {
      ...plan,
      groups: groups.filter((group) => group.count !== 0),
      updatedAt: ctx.stamp,
    }
    if (!v.is(PlanSchema, changed) || !canChangeGroups(doc, plan, changed.groups)) return doc
    return putRow(doc, 'plans', changed)
  }
}

/**
 * Takes a waiting dish off its plan, which leaves its day free to choose again. A dish outside
 * the groups has no place to leave free, so its day goes to the group for its protein, or to
 * a new group of one day.
 */
function takenOff(doc: Doc, ctx: Ctx, dish: Dish): Doc {
  const without = putRow(doc, 'dishes', { ...dish, deleted: true, updatedAt: ctx.stamp })
  const plan = doc.plans[dish.planId]
  const proteinId = doc.recipes[dish.recipeId]?.mainProteinId
  if (dish.groupId !== null || plan === undefined || proteinId === undefined) return without
  const group = mostSpecific(plan.groups, proteinId)
  const groups =
    group === undefined
      ? [...plan.groups, { id: ctx.newId(), proteinIds: [proteinId], count: 1 }]
      : addDay(plan.groups, group, 1)
  return putRow(without, 'plans', { ...plan, groups, updatedAt: ctx.stamp })
}

/** Takes a dish that still waits to be cooked off its plan. Its day can be chosen again. */
export function takeOffPlan(dishId: Id): Command {
  return (doc, ctx) => {
    const dish = doc.dishes[dishId]
    return dish === undefined || !isToCook(dish) ? doc : takenOff(doc, ctx, dish)
  }
}

/** Takes every dish that still waits to be cooked off the plan. */
export function clearLeftDishes(planId: Id): Command {
  return (doc, ctx) =>
    uncookedDishes(doc, planId).reduce((next, dish) => takenOff(next, ctx, dish), doc)
}

function setRemoved(id: Id, deleted: boolean): Command {
  return (doc, ctx) => {
    const plan = doc.plans[id]
    if (plan === undefined || isGone(plan) || plan.deleted === deleted) return doc
    return putRow(doc, 'plans', { ...plan, deleted, updatedAt: ctx.stamp })
  }
}

/** A plan can go while nothing in it was cooked or swapped: that history must not vanish. */
export function canRemovePlan(doc: Doc, planId: Id): boolean {
  return planDishes(doc, planId).every(isToCook)
}

/**
 * Hides the plan. The dishes it had carried over go back to where they came from; its own
 * dishes are kept, so restorePlan brings those back with it.
 */
export function removePlan(id: Id): Command {
  return (doc, ctx) => {
    if (!canRemovePlan(doc, id)) return doc
    return planDishes(doc, id).reduce(
      (next, dish) => {
        if (dish.carriedFrom === undefined) return next
        const { carriedFrom, ...rest } = dish
        return putRow(next, 'dishes', { ...rest, ...carriedFrom, updatedAt: ctx.stamp })
      },
      setRemoved(id, true)(doc, ctx),
    )
  }
}

export function restorePlan(id: Id): Command {
  return setRemoved(id, false)
}

/**
 * A removed plan can come back while its days still add up. They no longer do once the dishes
 * it had carried over outside its groups went back to the old plan or into another one.
 */
export function canRestorePlan(doc: Doc, plan: Plan): boolean {
  if (isGone(plan)) return false
  return daysLeft(plan.kind, plan.startDate, plan.groups, carriedDishes(doc, plan.id).length) === 0
}

/** The plans that were removed and can still come back, latest start date first. */
export function removedPlans(doc: Doc): Plan[] {
  return Object.values(doc.plans)
    .filter((plan) => plan.deleted && !isGone(plan))
    .toSorted((a, b) => b.startDate.localeCompare(a.startDate))
}

/**
 * Removes a removed plan for good. This cannot be taken back: its row stays only as a marker
 * that keeps it gone on every device, and its dishes and own grocery items go with it.
 */
export function removePlanForGood(id: Id): Command {
  return (doc, ctx) => {
    const plan = doc.plans[id]
    if (plan === undefined || !plan.deleted || isGone(plan)) return doc
    const removed = { deleted: true, updatedAt: ctx.stamp }
    let next = putRow(doc, 'plans', { ...plan, ...removed, groups: [], gone: true })
    for (const dish of planDishes(doc, id)) {
      next = putRow(next, 'dishes', { ...dish, ...removed })
    }
    for (const item of live(doc.groceryItems)) {
      if (item.planId === id) next = putRow(next, 'groceryItems', { ...item, ...removed })
    }
    return next
  }
}

/**
 * What eating something other than planned added up to. For leftovers, the protein eaten
 * instead counts as one extra and the protein of the dropped dish as one missed; the same
 * goes for a dish that was cooked in place of another. A dish cooked in a group that does not
 * ask for its protein is one extra, and one missed for the group's protein when it has just
 * one. The same protein on both sides cancels out.
 */
export function leftoversNote(doc: Doc, planId: Id): LeftoversNote {
  const net = new Map<Id, number>()
  const tally = (proteinId: Id | undefined, change: number) => {
    if (proteinId !== undefined) net.set(proteinId, (net.get(proteinId) ?? 0) + change)
  }
  const proteinOf = (recipeId: Id) => doc.recipes[recipeId]?.mainProteinId
  const groups = doc.plans[planId]?.groups ?? []

  for (const { recipeId, groupId, outcome } of planDishes(doc, planId)) {
    const eaten = proteinOf(recipeId)
    if (outcome?.kind === 'leftovers') {
      tally(proteinOf(outcome.fromRecipeId), 1)
      tally(eaten, -1)
    } else if (outcome?.kind === 'cooked' && outcome.insteadOf !== undefined) {
      tally(eaten, 1)
      tally(proteinOf(outcome.insteadOf), -1)
    } else if (outcome?.kind === 'cooked') {
      const asked = groups.find((group) => group.id === groupId)?.proteinIds
      if (asked === undefined || eaten === undefined || asked.includes(eaten)) continue
      tally(eaten, 1)
      if (asked.length === 1) tally(asked[0], -1)
    }
  }

  const name = (proteinId: Id) => doc.proteins[proteinId]?.name ?? proteinId
  const counts = [...net]
    .map(([proteinId, count]) => ({ proteinId, count }))
    .toSorted((a, b) => name(a.proteinId).localeCompare(name(b.proteinId)))
  return {
    extra: counts.filter(({ count }) => count > 0),
    missed: counts
      .filter(({ count }) => count < 0)
      .map(({ proteinId, count }) => ({ proteinId, count: -count })),
  }
}

/**
 * How many dishes the plan still wants chosen: the free places in its groups. None once it has
 * ended, when dishes may have moved on into the next plan.
 */
export function leftToChoose(doc: Doc, plan: Plan, today: IsoDate): number {
  if (hasEnded(plan, today)) return 0
  return plan.groups.reduce((sum, group) => sum + Math.max(freeSlots(doc, plan.id, group), 0), 0)
}

/** How far the plan has come: its days, and what became of the dishes picked for it. */
export function planProgress(doc: Doc, plan: Plan): PlanProgress {
  const dishes = planDishes(doc, plan.id)
  const withOutcome = (kind: Outcome['kind']) =>
    dishes.filter((dish) => dish.outcome?.kind === kind).length
  return {
    days: planLength(plan),
    picked: dishes.length,
    cooked: withOutcome('cooked'),
    leftovers: withOutcome('leftovers'),
    ateOut: withOutcome('ateOut'),
    toCook: dishes.filter(isToCook).length,
  }
}
