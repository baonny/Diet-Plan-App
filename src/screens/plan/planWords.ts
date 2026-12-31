import { formatDay } from '../../core/dates'
import { freeSlots } from '../../core/dishes'
import { live } from '../../core/doc'
import {
  groupLabel,
  hasEnded,
  leftToChoose,
  planLastDay,
  planProgress,
  type PlanProgress,
} from '../../core/plans'
import type { Doc, IsoDate, Outcome, Plan } from '../../core/types'
import { recipeName } from './dishOrder'

/** "1 dish", "2 dishes". */
export function countOf(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

/** The line under a plan's dates: its length, and when it starts, ends or ended. */
export function planSubtitle(plan: Plan, today: IsoDate): string {
  const kind = plan.kind === 'week' ? 'Week plan' : 'Month plan'
  if (plan.startDate > today) return `${kind} · starts ${formatDay(plan.startDate)}`
  const verb = hasEnded(plan, today) ? 'ended' : 'ends'
  return `${kind} · ${verb} ${formatDay(planLastDay(plan))}`
}

/** The days of a plan that are over: a dish was cooked, leftovers were eaten, or dinner was out. */
export function doneDays({ cooked, leftovers, ateOut }: PlanProgress): number {
  return cooked + leftovers + ateOut
}

/** How far a plan is, in parts: "3 of 7 done", "4 to cook", and "2 still to choose" if so. */
export function progressParts(progress: PlanProgress, toChoose: number): string[] {
  const parts = [`${doneDays(progress)} of ${progress.days} done`, `${progress.toCook} to cook`]
  if (toChoose > 0) parts.push(`${toChoose} still to choose`)
  return parts
}

/** "Cooked today" or "Cooked Tue 5 Jan". */
export function cookedWords(day: IsoDate, today: IsoDate): string {
  // A day after today can only come from a device whose clock runs ahead.
  return day >= today ? 'Cooked today' : `Cooked ${formatDay(day)}`
}

/** What a done dish says under its name. */
export function outcomeWords(doc: Doc, outcome: Outcome, today: IsoDate): string {
  if (outcome.kind === 'cooked') {
    const cooked = cookedWords(outcome.on, today)
    if (outcome.insteadOf === undefined) return cooked
    return `${cooked} instead of ${recipeName(doc, outcome.insteadOf)}`
  }
  const when = outcome.on >= today ? 'today' : `on ${formatDay(outcome.on)}`
  if (outcome.kind === 'leftovers') {
    return `Had leftovers of ${recipeName(doc, outcome.fromRecipeId)} ${when}`
  }
  return outcome.what === null ? `Ate out ${when}` : `Ate out ${when}: ${outcome.what}`
}

/** True when another plan starts after this one. */
export function hasLaterPlan(doc: Doc, plan: Plan): boolean {
  return live(doc.plans).some((other) => other.startDate > plan.startDate)
}

/** One thing the plan wants the user to know, with the screen that deals with it. */
export interface Callout {
  /** Tells the callouts of one plan apart. */
  id: string
  tone: 'info' | 'warning' | 'success'
  message: string
  action?: { label: string; to: string }
}

/** What the plan has to say right now, most pressing first. Usually nothing. */
export function planCallouts(doc: Doc, plan: Plan, today: IsoDate): Callout[] {
  const progress = planProgress(doc, plan)
  const { days, picked, toCook } = progress
  const toChoose = leftToChoose(doc, plan, today)
  const pick = `/plans/${plan.id}/pick`
  const isLatest = !hasLaterPlan(doc, plan)
  const callouts: Callout[] = []

  if (toChoose > 0) {
    callouts.push({
      id: 'choose',
      tone: 'info',
      message: `${countOf(toChoose, 'dish', 'dishes')} still to choose.`,
      action: { label: 'Choose', to: pick },
    })
  }
  for (const group of plan.groups) {
    // Two devices can each fill the same group; after a sync it then holds too many.
    const free = freeSlots(doc, plan.id, group)
    if (free >= 0) continue
    callouts.push({
      id: `too-many-${group.id}`,
      tone: 'warning',
      message: `${groupLabel(doc, group)} has ${group.count - free} dishes but only ${countOf(group.count, 'day', 'days')}.`,
      action: { label: 'Fix it', to: pick },
    })
  }
  if (hasEnded(plan, today) && toCook > 0 && isLatest) {
    const missed = toCook === 1 ? "1 dish wasn't" : `${toCook} dishes weren't`
    callouts.push({
      id: 'ended',
      tone: 'info',
      message: `This plan ended on ${formatDay(planLastDay(plan))}. ${missed} cooked.`,
      action: { label: 'Make the next plan', to: '/plans/new' },
    })
  }
  if (picked >= days && toCook === 0) {
    callouts.push({
      id: 'finished',
      tone: 'success',
      message: `That's the whole plan: ${doneDays(progress)} of ${days} done.`,
      action: isLatest ? { label: 'Plan the next one', to: '/plans/new' } : undefined,
    })
  }
  return callouts
}
