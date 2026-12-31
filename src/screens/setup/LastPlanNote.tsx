import { useDoc } from '../../app/store'
import { leftoversNote } from '../../core/plans'
import { proteinName } from '../../core/proteins'
import type { Id } from '../../core/types'
import { Banner } from '../../ui/Banner'

/** What the leftovers eaten during a plan added up to, shown when there were any. */
export function LastPlanNote({ planId }: { planId: Id }) {
  const doc = useDoc()
  const { extra, missed } = leftoversNote(doc, planId)
  const parts = [
    ...extra.map(({ proteinId, count }) => `${count} extra ${proteinName(doc, proteinId)}`),
    ...missed.map(({ proteinId, count }) => `missed ${count} ${proteinName(doc, proteinId)}`),
  ]

  if (parts.length === 0) return null
  return <Banner>Last plan: {parts.join(', ')}.</Banner>
}
