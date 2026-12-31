import { leftToChoose, planProgress } from '../../core/plans'
import type { Doc, IsoDate, Plan } from '../../core/types'

/** Why a plan's grocery list has no lines. */
export type EmptyListReason = 'no-dishes' | 'no-ingredients' | 'more-to-choose' | 'all-done'

export function emptyListReason(doc: Doc, plan: Plan, today: IsoDate): EmptyListReason {
  const { picked, toCook } = planProgress(doc, plan)
  if (picked === 0) return 'no-dishes'
  if (toCook > 0) return 'no-ingredients'
  return leftToChoose(doc, plan, today) > 0 ? 'more-to-choose' : 'all-done'
}
