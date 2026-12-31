import type { DayNotes } from '../../core/diary'
import { cx } from '../../ui/cx'
import { marksOf, type Mark } from './words'

const looks: Record<Mark['look'], string> = {
  good: 'bg-accent-soft text-on-accent-soft',
  plain: 'bg-tint text-ink',
  bad: 'bg-warning-soft text-on-warning-soft',
}

/** How a day felt, as small labels. Nothing at all for a day without any. */
export function DayMarks({ notes }: { notes: DayNotes }) {
  const marks = marksOf(notes)
  if (marks.length === 0) return null

  return (
    <span className="flex flex-wrap gap-1.5">
      {marks.map(({ words, look }) => (
        <span
          key={words}
          className={cx(
            'inline-flex min-h-7 items-center rounded-full px-2.5 text-sm font-bold whitespace-nowrap',
            looks[look],
          )}
        >
          {words}
        </span>
      ))}
    </span>
  )
}
