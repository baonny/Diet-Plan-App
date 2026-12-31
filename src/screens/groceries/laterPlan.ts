import { hasEnded, nextPlan } from '../../core/plans'
import type { Doc, IsoDate, Plan } from '../../core/types'

/** The plan to shop for after this one: the next to start, unless it is over already. */
export function laterPlan(doc: Doc, plan: Plan, today: IsoDate): Plan | null {
  const next = nextPlan(doc, plan)
  return next !== null && !hasEnded(next, today) ? next : null
}
