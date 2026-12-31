import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { countOf } from '../plan/planWords'
import type { DiaryMonth } from './months'

interface MonthFoldProps {
  month: DiaryMonth
  open: boolean
  onToggle: (open: boolean) => void
  /** The days of the month. Only drawn while the month is unfolded. */
  children: ReactNode
}

/** One month of the diary under its name. Tapping the name folds it away or unfolds it. */
export function MonthFold({ month, open, onToggle, children }: MonthFoldProps) {
  return (
    <details
      open={open}
      onToggle={(event) => onToggle(event.currentTarget.open)}
      className="group/month flex flex-col"
    >
      <summary className="pressable -mx-2 flex min-h-11 list-none items-center gap-3 rounded-control px-2 [&::-webkit-details-marker]:hidden">
        <h2 className="mr-auto text-lg font-extrabold">{month.title}</h2>
        {month.badDays > 0 && (
          <span className="text-sm font-bold text-ink-muted">
            {countOf(month.badDays, 'bad day', 'bad days')}
          </span>
        )}
        <ChevronDown
          aria-hidden
          className="size-5 shrink-0 text-ink-muted transition-pop group-open/month:rotate-180"
        />
      </summary>
      {open && children}
    </details>
  )
}
