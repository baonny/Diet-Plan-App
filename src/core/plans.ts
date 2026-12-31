import * as v from 'valibot'
import { addDays, formatRange, planDays, planEnd } from './dates'
import { carriedDishes, freeSlots, isToCook } from './dishes'
import { live, planDishes, putRow } from './doc'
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
} from './types'

export interface ProteinCount {
  proteinId: Id
  count: number
}

/** What the leftovers eaten during a plan added up to, protein by protein. */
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

function setRemoved(id: Id, deleted: boolean): Command {
  return (doc, ctx) => {
    const plan = doc.plans[id]
    if (plan === undefined || plan.deleted === deleted) return doc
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
  return daysLeft(plan.kind, plan.startDate, plan.groups, carriedDishes(doc, plan.id).length) === 0
}

/** The plans that were removed, latest start date first. */
export function removedPlans(doc: Doc): Plan[] {
  return Object.values(doc.plans)
    .filter((plan) => plan.deleted)
    .toSorted((a, b) => b.startDate.localeCompare(a.startDate))
}

/**
 * What the plan's leftovers added up to: the protein eaten instead counts as one extra, the
 * protein of the dropped dish as one missed, and the same protein on both sides cancels out.
 */
export function leftoversNote(doc: Doc, planId: Id): LeftoversNote {
  const net = new Map<Id, number>()
  const add = (recipeId: Id, change: number) => {
    const proteinId = doc.recipes[recipeId]?.mainProteinId
    if (proteinId !== undefined) net.set(proteinId, (net.get(proteinId) ?? 0) + change)
  }
  for (const { recipeId, outcome } of planDishes(doc, planId)) {
    if (outcome?.kind !== 'leftovers') continue
    add(outcome.fromRecipeId, 1)
    add(recipeId, -1)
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
    toCook: dishes.filter(isToCook).length,
  }
}
