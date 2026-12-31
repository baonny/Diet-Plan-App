import { useDoc } from '../../app/store'
import { leftoversNote } from '../../core/plans'
import { proteinName } from '../../core/proteins'
import type { Id } from '../../core/types'
import { Banner } from '../../ui/Banner'

/** What eating something other than planned added up to during a plan, shown when it did. */
export function LastPlanNote({ planId }: { planId: Id }) {
  const doc = useDoc()
  const { extra, missed } = leftoversNote(doc, planId)
  const parts = [
    ...extra.map(({ proteinId, count }) => `${count} more ${proteinName(doc, proteinId)}`),
    ...missed.map(({ proteinId, count }) => `${count} less ${proteinName(doc, proteinId)}`),
  ]

  if (parts.length === 0) return null
  return <Banner>Last plan: {parts.join(', ')} than planned.</Banner>
}
