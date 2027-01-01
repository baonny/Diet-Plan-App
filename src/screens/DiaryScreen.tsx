import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useDoc } from '../app/store'
import { useToday } from '../app/today'
import { isDay } from '../core/dates'
import { diary, firstDiaryDay } from '../core/diary'
import { Banner } from '../ui/Banner'
import { Card } from '../ui/Card'
import { IconButton } from '../ui/IconButton'
import { PageHeader } from '../ui/PageHeader'
import { DayNoteSheet } from './diary/DayNoteSheet'
import { DayRow } from './diary/DayRow'
import { MonthCalendar } from './diary/MonthCalendar'
import { diaryMonth, earliestMonth, monthDays, monthOf, shiftMonth } from './diary/months'
import { countOf } from './plan/planWords'
import { NotFoundScreen } from './NotFoundScreen'
import { PlainList } from './recipes/PlainList'

function rowId(date: string): string {
  return `day-${date}`
}

/**
 * The food diary: what was eaten each day and how the day felt, latest first, by month.
 * A day in the address (#/diary/2027-01-04) is open in its sheet, over the diary.
 */
export function DiaryScreen() {
  const { date } = useParams()
  const navigate = useNavigate()
  const doc = useDoc()
  const today = useToday()
  const opened = date !== undefined && isDay(date) && date <= today ? date : undefined
  // The day last tapped in a calendar: its row in the list stands out.
  const [picked, setPicked] = useState<string>()
  // The month on show. It starts at the day the diary was opened on, or at today.
  const [month, setMonth] = useState(() => monthOf(opened ?? today))
  // The day stays set while its sheet closes, so the sheet's title does not change.
  const [sheetDay, setSheetDay] = useState(opened ?? today)
  if (opened !== undefined && opened !== sheetDay) setSheetDay(opened)

  // An address with something other than a day that has come: nothing to show.
  if (date !== undefined && opened === undefined) return <NotFoundScreen />

  function pick(day: string) {
    setPicked(day)
    document.getElementById(rowId(day))?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  const firstEntry = firstDiaryDay(doc)
  const { first, last } = monthDays(month)
  const shown = diaryMonth(month, diary(doc, first, last < today ? last : today))
  const isEarliest = month <= earliestMonth(firstEntry, today)
  const isLatest = month >= monthOf(today)

  return (
    <>
      <PageHeader title="Diary" />
      <div className="flex flex-col gap-4">
        {firstEntry === null && (
          <Banner>
            Dinners you tick off on your plan show up here. Tap a day to add what you ate or how you
            felt.
          </Banner>
        )}
        <div className="flex min-h-11 items-center gap-1">
          <IconButton
            icon={ChevronLeft}
            aria-label="The month before"
            disabled={isEarliest}
            onClick={() => setMonth(shiftMonth(month, -1))}
          />
          <h2 aria-live="polite" className="min-w-0 flex-1 text-center text-lg font-extrabold">
            {shown.title}
          </h2>
          <IconButton
            icon={ChevronRight}
            aria-label="The month after"
            disabled={isLatest}
            onClick={() => setMonth(shiftMonth(month, 1))}
          />
        </div>
        {shown.badDays > 0 && (
          <p className="-mt-2 text-center text-sm font-bold text-ink-muted">
            {countOf(shown.badDays, 'bad day', 'bad days')}
          </p>
        )}
        {/* The calendar over the list on phones, beside it where there is room. */}
        <div className="lg:grid lg:grid-cols-[20rem_1fr] lg:items-start lg:gap-6">
          <div className="lg:sticky lg:top-4">
            <MonthCalendar
              month={shown}
              today={today}
              picked={picked}
              onPick={pick}
              showTip={Object.keys(doc.days).length === 0}
            />
          </div>
          <Card className="mt-3 px-2 py-1 lg:mt-0">
            <PlainList className="divide-y divide-line">
              {shown.days.map((day) => (
                <li key={day.date}>
                  <DayRow
                    day={day}
                    today={today}
                    id={rowId(day.date)}
                    picked={day.date === picked}
                  />
                </li>
              ))}
            </PlainList>
          </Card>
        </div>
      </div>
      <DayNoteSheet
        date={sheetDay}
        open={opened !== undefined}
        onClose={() => void navigate('/diary', { replace: true, preventScrollReset: true })}
      />
    </>
  )
}
