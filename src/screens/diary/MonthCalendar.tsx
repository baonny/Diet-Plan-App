import { Frown } from 'lucide-react'
import { Link } from 'react-router'
import { eatenWords, isBadDay } from '../../core/diary'
import type { IsoDate } from '../../core/types'
import { cx } from '../../ui/cx'
import { calendarWeeks, type DiaryMonth } from './months'
import { dayTitle } from './words'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/**
 * One month of the diary as a calendar. A dot marks a day with a dinner written down, a face
 * marks a bad day. Tapping a day shows it in the list; a day the list does not reach opens
 * straight away. A key under the calendar says what the marks mean.
 */
export function MonthCalendar({
  month,
  today,
  picked,
  onPick,
  showTip,
}: {
  month: DiaryMonth
  today: IsoDate
  /** The day last tapped, shown as chosen. */
  picked: IsoDate | undefined
  onPick: (date: IsoDate) => void
  /** Says what a tap does. For someone who has not written in the diary yet. */
  showTip: boolean
}) {
  const days = new Map(month.days.map((day) => [day.date, day]))

  return (
    <div className="mt-2 flex flex-col gap-2">
      <div role="grid" aria-label={month.title} className="flex flex-col gap-1">
        <div role="row" className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((name) => (
            <span
              key={name}
              role="columnheader"
              className="text-center text-xs font-bold text-ink-muted"
            >
              {name}
            </span>
          ))}
        </div>
        {calendarWeeks(month.month).map((week, row) => (
          <div key={row} role="row" className="grid grid-cols-7 gap-1">
            {week.map((date, column) => {
              if (date === null) return <span key={column} role="gridcell" />
              const number = Number(date.slice(8))
              if (date > today) {
                return (
                  <span
                    key={date}
                    role="gridcell"
                    className="flex min-h-14 items-start justify-center pt-1.5 text-sm text-ink-muted/60"
                  >
                    {number}
                  </span>
                )
              }
              const day = days.get(date)
              const eaten = day === undefined ? [] : eatenWords(day)
              const bad = day !== undefined && isBadDay(day.notes)
              const said = [
                dayTitle(date, today),
                eaten.length > 0 ? eaten.join(', ') : 'no dinner written down',
                ...(bad ? ['bad day'] : []),
              ].join(', ')
              const look = cx(
                'pressable flex min-h-14 flex-col items-center gap-1 rounded-control pt-1.5 text-sm font-bold',
                bad ? 'bg-warning-soft text-on-warning-soft' : 'bg-surface',
                date === today && 'inset-ring-2 inset-ring-primary',
                date === picked && 'inset-ring-2 inset-ring-ink',
              )
              const marks = (
                <>
                  {number}
                  <span aria-hidden className="flex items-center gap-1">
                    {eaten.length > 0 && <span className="size-2 rounded-full bg-accent" />}
                    {bad && <Frown className="size-5" />}
                  </span>
                </>
              )
              return day === undefined ? (
                <Link
                  key={date}
                  role="gridcell"
                  to={`/diary/${date}`}
                  replace
                  preventScrollReset
                  aria-label={said}
                  className={look}
                >
                  {marks}
                </Link>
              ) : (
                <button
                  key={date}
                  type="button"
                  role="gridcell"
                  aria-label={said}
                  aria-selected={date === picked}
                  onClick={() => onPick(date)}
                  className={look}
                >
                  {marks}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <CalendarKey showTip={showTip} />
    </div>
  )
}

/** What the marks in the calendar mean. Not read out: each day already says it in words. */
function CalendarKey({ showTip }: { showTip: boolean }) {
  return (
    <div className="flex flex-col gap-1 text-xs text-ink-muted">
      <p aria-hidden className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-accent" />
          Dinner
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Frown className="size-4 text-on-warning-soft" />
          Bad day
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3.5 rounded-sm inset-ring-2 inset-ring-primary" />
          Today
        </span>
      </p>
      {showTip && <p>Tap a date to find it in the list.</p>}
    </div>
  )
}
