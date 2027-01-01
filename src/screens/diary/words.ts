import { addDays, formatDay } from '../../core/dates'
import type { DayNotes } from '../../core/diary'
import type { Feeling, IsoDate } from '../../core/types'

/**
 * A day as a heading: "Today, Thu 31 Dec", "Yesterday, Wed 30 Dec" or "Tue 29 Dec". A day of
 * another year also says which: "Thu 31 Dec 2026".
 */
export function dayTitle(date: IsoDate, today: IsoDate): string {
  const day = formatDay(date)
  if (date === today) return `Today, ${day}`
  if (date === addDays(today, -1)) return `Yesterday, ${day}`
  const year = date.slice(0, 4)
  return year === today.slice(0, 4) ? day : `${day} ${year}`
}

export const FEELINGS: readonly { value: Feeling; label: string }[] = [
  { value: 'good', label: 'Good' },
  { value: 'so-so', label: 'So-so' },
  { value: 'bad', label: 'Bad' },
]

/** A short label on a day. `look` says how it is shown: as good news, as a warning, or plainly. */
export interface Mark {
  words: string
  look: 'good' | 'plain' | 'bad'
}

const FEELING_MARKS: Record<Feeling, Mark> = {
  good: { words: 'Felt good', look: 'good' },
  'so-so': { words: 'Felt so-so', look: 'plain' },
  bad: { words: 'Felt bad', look: 'bad' },
}

/** How a day felt, as labels: the feeling first, then "Stomach ache" and "Bloating". */
export function marksOf({ feeling, stomachAche, bloating }: DayNotes): Mark[] {
  const marks: Mark[] = feeling === null ? [] : [FEELING_MARKS[feeling]]
  if (stomachAche) marks.push({ words: 'Stomach ache', look: 'bad' })
  if (bloating) marks.push({ words: 'Bloating', look: 'bad' })
  return marks
}

/** Text as it is saved: without the spaces around it, and null when nothing is left. */
function tidy(text: string | null): string | null {
  return text?.trim() || null
}

/** True when what is typed about a day would save as something other than what is saved now. */
export function notesChanged(saved: DayNotes, typed: DayNotes): boolean {
  return (
    typed.feeling !== saved.feeling ||
    typed.stomachAche !== saved.stomachAche ||
    typed.bloating !== saved.bloating ||
    tidy(typed.note) !== tidy(saved.note) ||
    tidy(typed.ate) !== tidy(saved.ate)
  )
}
