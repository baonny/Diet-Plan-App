import { addDays, formatMonth } from '../../core/dates'
import { isBadDay, type DiaryDay } from '../../core/diary'
import type { IsoDate } from '../../core/types'

/** How far back the diary can always be turned, so earlier days can be filled in. */
const MONTHS_ALWAYS_REACHABLE = 12

/** The month a day is in, written "2027-01". */
export function monthOf(date: IsoDate): string {
  return date.slice(0, 7)
}

/** The month so many months later (or earlier, for a number below 0). */
export function shiftMonth(month: string, by: number): string {
  const [year = 0, number = 1] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7)
}

/** The first and the last day of a month. */
export function monthDays(month: string): { first: IsoDate; last: IsoDate } {
  return { first: `${month}-01`, last: addDays(`${shiftMonth(month, 1)}-01`, -1) }
}

/** The earliest month the diary turns back to: that of its first entry, and at least a year back. */
export function earliestMonth(firstEntry: IsoDate | null, today: IsoDate): string {
  const yearBack = shiftMonth(monthOf(today), -MONTHS_ALWAYS_REACHABLE)
  return firstEntry !== null && monthOf(firstEntry) < yearBack ? monthOf(firstEntry) : yearBack
}

export interface DiaryMonth {
  /** Written "2027-01". */
  month: string
  /** "January 2027" */
  title: string
  days: DiaryDay[]
  /** How many of its days felt bad, or came with a stomach ache or bloating. */
  badDays: number
}

/** One month of the diary from its days. */
export function diaryMonth(month: string, days: DiaryDay[]): DiaryMonth {
  return {
    month,
    title: formatMonth(`${month}-01`),
    days,
    badDays: days.filter((day) => isBadDay(day.notes)).length,
  }
}

/**
 * A month ("2027-01") as rows of seven days, Monday first, for a calendar. The places before
 * its first day and after its last are null.
 */
export function calendarWeeks(month: string): (IsoDate | null)[][] {
  const { first, last } = monthDays(month)
  // 1 January 1970 was a Thursday; this gives Monday 0 to Sunday 6.
  const weekday = (((Date.parse(first) / 86_400_000 + 3) % 7) + 7) % 7
  const cells: (IsoDate | null)[] = Array.from({ length: weekday }, () => null)
  for (let day = first; day <= last; day = addDays(day, 1)) cells.push(day)
  while (cells.length % 7 !== 0) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7))
}
