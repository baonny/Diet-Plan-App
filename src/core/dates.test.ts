import { describe, expect, test } from 'vitest'
import {
  DAY_MS,
  addDays,
  addMonth,
  ago,
  dayStart,
  daysBetween,
  formatDay,
  formatMonth,
  formatRange,
  isDay,
  localDate,
  planDays,
  planEnd,
} from './dates'

describe('planDays', () => {
  test('a week is always 7 dishes', () => {
    expect(planDays('week', '2027-01-04')).toBe(7)
  })

  test('a month runs to the same date next month', () => {
    expect(planDays('month', '2027-01-15')).toBe(31)
    expect(planDays('month', '2027-02-01')).toBe(28)
    expect(planDays('month', '2027-04-10')).toBe(30)
  })

  test('a start date that does not exist next month stops at that month end', () => {
    expect(planDays('month', '2027-01-31')).toBe(28)
    expect(planDays('month', '2027-01-30')).toBe(29)
    expect(planDays('month', '2027-01-29')).toBe(30)
    expect(planDays('month', '2027-03-31')).toBe(30)
  })

  test('leap years add a day', () => {
    expect(planDays('month', '2028-02-01')).toBe(29)
    expect(planDays('month', '2028-01-31')).toBe(29)
  })

  test('a month that crosses new year', () => {
    expect(planDays('month', '2026-12-30')).toBe(31)
  })
})

describe('planEnd', () => {
  test('is the last day the plan covers', () => {
    expect(planEnd('week', '2027-01-04')).toBe('2027-01-10')
    expect(planEnd('month', '2027-01-15')).toBe('2027-02-14')
    expect(planEnd('month', '2027-01-31')).toBe('2027-02-27')
  })
})

describe('date maths', () => {
  test('addDays crosses months and years', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
  })

  test('daysBetween ignores daylight-saving changes', () => {
    expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2)
    expect(daysBetween('2027-11-06', '2027-11-08')).toBe(2)
    expect(daysBetween('2027-01-10', '2027-01-04')).toBe(-6)
  })

  test('addMonth keeps the day when it exists', () => {
    expect(addMonth('2027-05-17')).toBe('2027-06-17')
    expect(addMonth('2027-12-05')).toBe('2028-01-05')
  })

  test('localDate reads the calendar day of a moment', () => {
    expect(localDate(new Date(2027, 0, 4, 23, 59))).toBe('2027-01-04')
    expect(localDate(new Date(2027, 11, 31, 0, 1))).toBe('2027-12-31')
  })
})

describe('labels', () => {
  test('formatDay names the weekday, day and month', () => {
    expect(formatDay('2027-01-04')).toBe('Mon 4 Jan')
    expect(formatDay('2026-12-31')).toBe('Thu 31 Dec')
  })

  test('formatRange shortens a range inside one month', () => {
    expect(formatRange('2027-01-04', '2027-01-10')).toBe('4–10 Jan')
  })

  test('formatRange names both months when the range crosses one', () => {
    expect(formatRange('2027-01-28', '2027-02-03')).toBe('28 Jan – 3 Feb')
  })

  test('ago speaks in everyday words', () => {
    expect(ago('2027-01-10', '2027-01-10')).toBe('today')
    expect(ago('2027-01-09', '2027-01-10')).toBe('yesterday')
    expect(ago('2027-01-05', '2027-01-10')).toBe('5 days ago')
    expect(ago('2026-12-20', '2027-01-10')).toBe('3 weeks ago')
    expect(ago('2026-10-10', '2027-01-10')).toBe('3 months ago')
    expect(ago('2024-01-10', '2027-01-10')).toBe('3 years ago')
  })
})

describe('isDay', () => {
  test('is true for a day that exists, written year-month-day', () => {
    expect(isDay('2027-01-04')).toBe(true)
    expect(isDay('2028-02-29')).toBe(true)
  })

  test('is false for a day that does not exist and for any other text', () => {
    expect(isDay('2027-02-29')).toBe(false)
    expect(isDay('2027-13-01')).toBe(false)
    expect(isDay('2027-1-4')).toBe(false)
    expect(isDay('4 Jan 2027')).toBe(false)
    expect(isDay('')).toBe(false)
  })
})

describe('formatMonth', () => {
  test('names the month and the year a day is in', () => {
    expect(formatMonth('2027-01-04')).toBe('January 2027')
    expect(formatMonth('2026-12-31')).toBe('December 2026')
  })
})

describe('dayStart', () => {
  test('is the moment a day starts, a day apart from the next', () => {
    expect(dayStart('1970-01-01')).toBe(0)
    expect(dayStart('2027-01-05') - dayStart('2027-01-04')).toBe(DAY_MS)
  })
})
