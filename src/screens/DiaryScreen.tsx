import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useDoc } from '../app/store'
import { useToday } from '../app/today'
import { isDay } from '../core/dates'
import { diary, firstDiaryDay } from '../core/diary'
import { Banner } from '../ui/Banner'
import { Card } from '../ui/Card'
import { PageHeader } from '../ui/PageHeader'
import { SegmentedControl } from '../ui/SegmentedControl'
import { BadDays } from './diary/BadDays'
import { DayNoteSheet } from './diary/DayNoteSheet'
import { DayRow } from './diary/DayRow'
import { MonthFold } from './diary/MonthFold'
import { byMonth, diaryStart, openAtFirst } from './diary/months'
import { NotFoundScreen } from './NotFoundScreen'
import { PlainList } from './recipes/PlainList'

const VIEWS = [
  { value: 'all', label: 'Every day' },
  { value: 'bad', label: 'Days I felt bad' },
] as const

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
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('all')
  // The day the diary was first shown on, if any: its month starts out unfolded.
  const [openedFirst] = useState(opened)
  // The months the person folded or unfolded by hand. The others follow openAtFirst.
  const [folds, setFolds] = useState<Record<string, boolean>>({})
  // The day stays set while its sheet closes, so the sheet's title does not change.
  const [sheetDay, setSheetDay] = useState(opened ?? today)
  if (opened !== undefined && opened !== sheetDay) setSheetDay(opened)

  useEffect(() => {
    // The diary opens at its top. A day it was opened on may lie far below.
    if (openedFirst !== undefined) {
      document.getElementById(rowId(openedFirst))?.scrollIntoView({ block: 'center' })
    }
  }, [openedFirst])

  // An address with something other than a day that has come: nothing to show.
  if (date !== undefined && opened === undefined) return <NotFoundScreen />

  const firstEntry = firstDiaryDay(doc)
  const months = byMonth(diary(doc, diaryStart(firstEntry, today), today))
  const unfolded = openAtFirst(today, openedFirst)

  return (
    <>
      <PageHeader title="Diary" />
      <div className="flex flex-col gap-4">
        <SegmentedControl label="Days to show" options={VIEWS} value={view} onChange={setView} />
        {view === 'bad' ? (
          <BadDays today={today} />
        ) : (
          <>
            {firstEntry === null && (
              <Banner>
                Dinners you tick off on your plan show up here. Tap a day to add what you ate or how
                you felt.
              </Banner>
            )}
            {months.map((month) => (
              <MonthFold
                key={month.month}
                month={month}
                open={folds[month.month] ?? unfolded.includes(month.month)}
                onToggle={(open) => setFolds((before) => ({ ...before, [month.month]: open }))}
              >
                <Card className="mt-2 px-2 py-1">
                  <PlainList className="divide-y divide-line">
                    {month.days.map((day) => (
                      <li key={day.date}>
                        <DayRow day={day} today={today} id={rowId(day.date)} />
                      </li>
                    ))}
                  </PlainList>
                </Card>
              </MonthFold>
            ))}
          </>
        )}
      </div>
      <DayNoteSheet
        date={sheetDay}
        open={opened !== undefined}
        onClose={() => void navigate('/diary', { replace: true, preventScrollReset: true })}
      />
    </>
  )
}
