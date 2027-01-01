import { addDays, formatMonth } from '../../core/dates'
import { isBadDay, type DiaryDay } from '../../core/diary'
import type { IsoDate } from '../../core/types'

/** The diary always lists at least this many days, so the last ones can be filled in. */
const DAYS_ALWAYS_LISTED = 14

/** The first day the diary lists: its first entry, and never later than two weeks ago. */
export function diaryStart(firstEntry: IsoDate | null, today: IsoDate): IsoDate {
  const twoWeeksAgo = addDays(today, 1 - DAYS_ALWAYS_LISTED)
  return firstEntry !== null && firstEntry < twoWeeksAgo ? firstEntry : twoWeeksAgo
}

/** The month a day is in, written "2027-01". */
export function monthOf(date: IsoDate): string {
  return date.slice(0, 7)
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

/** The days of the diary by month, in the order they are given. */
export function byMonth(days: DiaryDay[]): DiaryMonth[] {
  const months = new Map<string, DiaryDay[]>()
  for (const day of days) {
    months.set(monthOf(day.date), [...(months.get(monthOf(day.date)) ?? []), day])
  }
  return [...months].map(([month, inMonth]) => ({
    month,
    title: formatMonth(`${month}-01`),
    days: inMonth,
    badDays: inMonth.filter((day) => isBadDay(day.notes)).length,
  }))
}

/**
 * The months that start out unfolded: the ones the last week falls in, and the month of the
 * day the diary was opened on, if any. Older months start folded, so the list stays short.
 */
export function openAtFirst(today: IsoDate, openedOn?: IsoDate): string[] {
  const dates = [today, addDays(today, -6), ...(openedOn === undefined ? [] : [openedOn])]
  return [...new Set(dates.map(monthOf))]
}

/**
 * A month ("2027-01") as rows of seven days, Monday first, for a calendar. The places before
 * its first day and after its last are null.
 */
export function calendarWeeks(month: string): (IsoDate | null)[][] {
  const first = `${month}-01`
  // 1 January 1970 was a Thursday; this gives Monday 0 to Sunday 6.
  const weekday = (((Date.parse(first) / 86_400_000 + 3) % 7) + 7) % 7
  const cells: (IsoDate | null)[] = Array.from({ length: weekday }, () => null)
  for (let day = first; monthOf(day) === month; day = addDays(day, 1)) cells.push(day)
  while (cells.length % 7 !== 0) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7))
}
