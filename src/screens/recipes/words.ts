import { formatDay } from '../../core/dates'
import { groupLabel, planLabel, type PlanPlace } from '../../core/plans'
import type { Doc, IsoDate, Plan } from '../../core/types'

/** What removing a recipe for good does, for the question that asks first. */
export const RECIPE_GONE_FOR_GOOD =
  'The recipe and its photo are erased on all your devices. Plans that hold it still show its name.'

/** A count with its noun: "1 recipe", "6 recipes". */
export function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

/** How often a recipe was cooked: "Cooked once", "Cooked 6 times". */
export function cookedTimes(times: number): string {
  if (times === 0) return 'Not cooked yet'
  return times === 1 ? 'Cooked once' : `Cooked ${times} times`
}

/**
 * The line a recipe shows when eating it came with a bad day: "You felt bad on 2 of the 5 days
 * you ate this". Null when there is nothing to say.
 */
export function feelingLine({ days, badDays }: { days: number; badDays: number }): string | null {
  if (badDays === 0) return null
  if (days === 1) return 'You felt bad on the one day you ate this.'
  return badDays === days
    ? `You felt bad on all ${days} days you ate this.`
    : `You felt bad on ${badDays} of the ${days} days you ate this.`
}

/** A day in words, with its year when that is not this year: "Mon 4 Jan", "Sun 4 Jan 2026". */
export function dayWords(day: IsoDate, today: IsoDate): string {
  const year = day.slice(0, 4)
  return year === today.slice(0, 4) ? formatDay(day) : `${formatDay(day)} ${year}`
}

/** A plan as seen from today: "this plan", or "the plan of 4–10 Jan" for one still to start. */
export function planWords(plan: Plan, today: IsoDate): string {
  return plan.startDate <= today ? 'this plan' : `the plan of ${planLabel(plan, today)}`
}

/** Where "Add to plan" put a recipe: "Added to this plan, on a Chicken or Tofu day". */
export function addedWords(doc: Doc, { plan, group }: PlanPlace, today: IsoDate): string {
  return `Added to ${planWords(plan, today)}, on a ${groupLabel(doc, group)} day`
}
