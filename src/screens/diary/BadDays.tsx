import { Smile } from 'lucide-react'
import { useDoc } from '../../app/store'
import { badDays } from '../../core/diary'
import type { IsoDate } from '../../core/types'
import { Card } from '../../ui/Card'
import { EmptyState } from '../../ui/EmptyState'
import { PlainList } from '../recipes/PlainList'
import { DayRow } from './DayRow'

/**
 * The days that felt bad or came with a stomach ache or bloating, latest first. Each is shown
 * with the day before it, because what was eaten on either may be the cause.
 */
export function BadDays({ today }: { today: IsoDate }) {
  const doc = useDoc()
  const days = badDays(doc)

  if (days.length === 0) {
    return (
      <EmptyState
        icon={Smile}
        title="No bad days written down"
        text="When a day feels bad, or comes with a stomach ache or bloating, mark it in the diary. It then shows here with what you ate that day and the day before."
      />
    )
  }

  return (
    <PlainList className="flex flex-col gap-3">
      {days.map(({ day, dayBefore }) => (
        <li key={day.date}>
          <Card className="divide-y divide-line px-2 py-1">
            <div>
              <DayRow day={day} today={today} />
            </div>
            <div>
              <DayRow day={dayBefore} today={today} label="The day before" />
            </div>
          </Card>
        </li>
      ))}
    </PlainList>
  )
}
