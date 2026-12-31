import { ChevronDown } from 'lucide-react'
import type { IsoDate } from '../../core/types'
import { PlainList } from './PlainList'
import { cookedTimes, dayWords } from './words'

interface CookedHistoryProps {
  /** Every day the recipe was cooked, latest first. */
  days: IsoDate[]
  today: IsoDate
}

/** How often a recipe was cooked, opening into the list of days. Nothing while it never was. */
export function CookedHistory({ days, today }: CookedHistoryProps) {
  if (days.length === 0) return null
  return (
    <details className="group/history">
      <summary className="pressable -ml-2 inline-flex min-h-11 items-center gap-1 rounded-control px-2 font-bold text-primary [&::-webkit-details-marker]:hidden">
        {cookedTimes(days.length)}
        <ChevronDown
          aria-hidden
          className="size-5 shrink-0 transition-pop group-open/history:rotate-180"
        />
      </summary>
      <PlainList className="columns-2 gap-x-6 pb-1 text-ink-muted sm:columns-3 lg:columns-2">
        {days.map((day, index) => (
          <li key={index} className="py-0.5">
            {dayWords(day, today)}
          </li>
        ))}
      </PlainList>
    </details>
  )
}
