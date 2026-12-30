import * as v from 'valibot'
import { addDays, formatRange, planDays, planEnd } from './dates'
import { isToCook } from './dishes'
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

/** The plan's dates, like "4–10 Jan". */
export function planLabel(plan: Plan): string {
  return formatRange(plan.startDate, planLastDay(plan))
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

/**
 * The plan the home screen and the grocery tab show: the one in use today, else the next one
 * to start, else the one that ended last.
 */
export function homePlan(doc: Doc, today: IsoDate): Plan | null {
  const upcoming = plansNewestFirst(doc).filter((plan) => plan.startDate > today)
  return currentPlan(doc, today) ?? upcoming.at(-1) ?? plansNewestFirst(doc)[0] ?? null
}

export function hasEnded(plan: Plan, today: IsoDate): boolean {
  return planLastDay(plan) < today
}

/** The latest plan that starts on or before `startDate`: the one a new plan follows on from. */
export function previousPlan(doc: Doc, startDate: IsoDate): Plan | null {
  return plansStartedBy(doc, startDate)[0] ?? null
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

/**
 * Takes one day off the group that allows the protein and the fewest other proteins.
 * A group left without days goes. When no group allows the protein, nothing changes.
 */
function takeDayOff(groups: Group[], proteinId: Id): Group[] {
  const [mostSpecific] = groups
    .filter((group) => group.proteinIds.includes(proteinId))
    .toSorted((a, b) => a.proteinIds.length - b.proteinIds.length)
  return groups
    .map((group) => (group === mostSpecific ? { ...group, count: group.count - 1 } : group))
    .filter((group) => group.count > 0)
}

/**
 * The protein counts a new plan starts with: those of the last plan of the same kind, or of
 * the last plan of any kind, less one day for each dish carried over into the new plan.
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
  return carriedProteins.reduce(takeDayOff, groups).map((group) => ({ ...group, id: newId() }))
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
 * Saves a new plan. Dishes in `carryOver` move into it, outside any protein group; dishes in
 * `drop` are removed. The screen checks with daysLeft that the counts add up before calling this.
 * A plan that breaks the data shapes (a group with no days or no protein, say) is not saved.
 */
export function createPlan(args: {
  id: Id
  kind: PlanKind
  startDate: IsoDate
  groups: Group[]
  carryOver: Id[]
  drop: Id[]
}): Command {
  const { id, kind, startDate, groups, carryOver, drop } = args
  return (doc, ctx) => {
    const plan: Plan = { id, updatedAt: ctx.stamp, deleted: false, kind, startDate, groups }
    // Sync stops for good on data it cannot read back, so such a plan must never get in.
    if (!v.is(PlanSchema, plan)) return doc
    const planned = putRow(doc, 'plans', plan)
    const carried = changeToCook(planned, ctx, carryOver, { planId: id, groupId: null })
    return changeToCook(carried, ctx, drop, { deleted: true })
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

/** Hides the plan. Its dishes are kept, so restorePlan brings everything back. */
export function removePlan(id: Id): Command {
  return (doc, ctx) => (canRemovePlan(doc, id) ? setRemoved(id, true)(doc, ctx) : doc)
}

export function restorePlan(id: Id): Command {
  return setRemoved(id, false)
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
