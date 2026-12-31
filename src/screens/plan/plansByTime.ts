import { hasEnded, plansNewestFirst } from '../../core/plans'
import type { Doc, IsoDate, Plan } from '../../core/types'

export interface PlansByTime {
  /** The plans whose dates cover today, the one started last first. */
  now: Plan[]
  /** The plans that have not started, the soonest first. */
  comingUp: Plan[]
  /** The plans that have ended, the most recent first. */
  earlier: Plan[]
}

/** Every plan, sorted into the three sections of the plans screen. */
export function plansByTime(doc: Doc, today: IsoDate): PlansByTime {
  const plans = plansNewestFirst(doc)
  return {
    now: plans.filter((plan) => plan.startDate <= today && !hasEnded(plan, today)),
    comingUp: plans.filter((plan) => plan.startDate > today).toReversed(),
    earlier: plans.filter((plan) => hasEnded(plan, today)),
  }
}

/** The id of a plan's card on the plans screen, so the keyboard focus can be sent to it. */
export function planCardId(plan: Plan): string {
  return `plan-${plan.id}`
}
