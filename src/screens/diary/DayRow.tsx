import { ChevronRight, Frown } from 'lucide-react'
import { Link } from 'react-router'
import { eatenWords, isBadDay, type DiaryDay } from '../../core/diary'
import type { IsoDate } from '../../core/types'
import { cx } from '../../ui/cx'
import { DayMarks } from './DayMarks'
import { dayTitle } from './words'

interface DayRowProps {
  day: DiaryDay
  today: IsoDate
  id?: string
  /** Picked in the calendar: the row stands out. */
  picked?: boolean
}

/**
 * One day of the diary: what was eaten, how it felt and the note. Tapping it opens the day,
 * over the diary and without adding a step to go back through.
 */
export function DayRow({ day, today, id, picked = false }: DayRowProps) {
  const eaten = eatenWords(day)
  const { note } = day.notes

  return (
    <Link
      id={id}
      to={`/diary/${day.date}`}
      replace
      preventScrollReset
      className={cx(
        'pressable flex min-h-14 items-center gap-2 rounded-control px-2 py-2.5',
        picked && 'bg-tint',
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-sm font-bold text-ink-muted">{dayTitle(day.date, today)}</span>
        {eaten.length === 0 ? (
          <span className="text-ink-muted">No dinner written down</span>
        ) : (
          eaten.map((words, index) => (
            // A day can hold the same words twice, so the place in the list is the key.
            <span key={index} className="font-bold wrap-anywhere">
              {words}
            </span>
          ))
        )}
        <DayMarks notes={day.notes} />
        {note !== null && (
          <span className="line-clamp-3 text-sm wrap-anywhere text-ink-muted">{note}</span>
        )}
      </span>
      {isBadDay(day.notes) && (
        <Frown aria-label="Felt bad" className="size-6 shrink-0 text-on-warning-soft" />
      )}
      <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-muted" />
    </Link>
  )
}
