import type { IsoDate, PlanKind } from './types'

export const DAY_MS = 86_400_000

/** Date maths runs on UTC midnights so daylight-saving changes can never shift a day. */
function toUtc(date: IsoDate): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  return Date.UTC(year, month - 1, day)
}

/** The moment a day starts, on the clock that stamps use. Good for telling how old a day is. */
export function dayStart(date: IsoDate): number {
  return toUtc(date)
}

/** True for a day that exists, written like "2027-01-04". "2027-02-30" is not one. */
export function isDay(text: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && fromUtc(toUtc(text)) === text
}

function fromUtc(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10)
}

/** The calendar day a moment falls on where the user is. */
export function localDate(moment: Date): IsoDate {
  const month = String(moment.getMonth() + 1).padStart(2, '0')
  const day = String(moment.getDate()).padStart(2, '0')
  return `${moment.getFullYear()}-${month}-${day}`
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtc(toUtc(date) + days * DAY_MS)
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS)
}

/** The same day next month, or that month's last day when it is shorter (31 Jan -> 28 Feb). */
export function addMonth(date: IsoDate): IsoDate {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const lastDayOfNextMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return fromUtc(Date.UTC(year, month, Math.min(day, lastDayOfNextMonth)))
}

/** How many dishes a plan holds: 7 for a week, one per day up to the same date next month. */
export function planDays(kind: PlanKind, startDate: IsoDate): number {
  return kind === 'week' ? 7 : daysBetween(startDate, addMonth(startDate))
}

/** The last day a plan covers. */
export function planEnd(kind: PlanKind, startDate: IsoDate): IsoDate {
  return addDays(startDate, planDays(kind, startDate) - 1)
}

const dayMonth = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

const weekdayDayMonth = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

const monthYear = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

/** The month a day is in, in words: "January 2027". */
export function formatMonth(date: IsoDate): string {
  return monthYear.format(new Date(toUtc(date)))
}

/** One day in words: "Mon 4 Jan". */
export function formatDay(date: IsoDate): string {
  return weekdayDayMonth.format(new Date(toUtc(date))).replace(',', '')
}

/** "4–10 Jan", or "28 Jan – 3 Feb" when the plan crosses a month. */
export function formatRange(start: IsoDate, end: IsoDate): string {
  const from = new Date(toUtc(start))
  const to = new Date(toUtc(end))
  const sameMonth = start.slice(0, 7) === end.slice(0, 7)
  return sameMonth
    ? `${from.getUTCDate()}–${dayMonth.format(to)}`
    : `${dayMonth.format(from)} – ${dayMonth.format(to)}`
}

/** How long ago a day was, in everyday words. */
export function ago(date: IsoDate, today: IsoDate): string {
  const days = daysBetween(date, today)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 14) return `${days} days ago`
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`
  if (days < 730) return `${Math.floor(days / 30)} months ago`
  return `${Math.floor(days / 365)} years ago`
}
