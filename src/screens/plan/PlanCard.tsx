import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { useDoc } from '../../app/store'
import { useToday } from '../../app/today'
import { leftToChoose, planLabel, planProgress } from '../../core/plans'
import type { Plan } from '../../core/types'
import { Card } from '../../ui/Card'
import { Chip } from '../../ui/Chip'
import { planCardId } from './plansByTime'
import { ProgressWords } from './ProgressWords'

/** One plan in the list of plans: its dates, its length and how far it is. Opens the plan. */
export function PlanCard({ plan }: { plan: Plan }) {
  const doc = useDoc()
  const today = useToday()
  return (
    <Link
      id={planCardId(plan)}
      to={`/plans/${plan.id}`}
      className="pressable block h-full rounded-card"
    >
      <Card className="flex h-full items-center gap-3">
        <span className="flex min-w-0 flex-1 flex-col gap-1 self-start">
          <span className="flex items-start gap-2">
            <span className="min-w-0 flex-1 text-lg font-extrabold">{planLabel(plan, today)}</span>
            <Chip>{plan.kind === 'week' ? 'Week' : 'Month'}</Chip>
          </span>
          <span className="text-ink-muted">
            <ProgressWords
              progress={planProgress(doc, plan)}
              toChoose={leftToChoose(doc, plan, today)}
            />
          </span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-muted" />
      </Card>
    </Link>
  )
}
