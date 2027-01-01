import { describe, expect, test } from 'vitest'
import type { DayNotes, DiaryDay } from '../../core/diary'
import { calendarWeeks, diaryMonth, earliestMonth, monthDays, monthOf, shiftMonth } from './months'

const NOTHING: DayNotes = {
  feeling: null,
  stomachAche: false,
  bloating: false,
  note: null,
  ate: null,
}
const day = (date: string, notes: Partial<DayNotes> = {}): DiaryDay => ({
  date,
  meals: [],
  notes: { ...NOTHING, ...notes },
})

describe('months', () => {
  test('monthOf gives the month of a day', () => {
    expect(monthOf('2027-01-04')).toBe('2027-01')
  })

  test('shiftMonth moves forward and back, over the turn of the year', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(shiftMonth('2027-03', -12)).toBe('2026-03')
    expect(shiftMonth('2027-05', 0)).toBe('2027-05')
  })

  test('monthDays gives the first and the last day, also in February', () => {
    expect(monthDays('2027-01')).toEqual({ first: '2027-01-01', last: '2027-01-31' })
    expect(monthDays('2027-02')).toEqual({ first: '2027-02-01', last: '2027-02-28' })
    expect(monthDays('2028-02').last).toBe('2028-02-29')
  })

  test('the diary turns back a year, or to its first entry when that is earlier', () => {
    expect(earliestMonth(null, '2027-03-10')).toBe('2026-03')
    expect(earliestMonth('2027-02-01', '2027-03-10')).toBe('2026-03')
    expect(earliestMonth('2025-07-20', '2027-03-10')).toBe('2025-07')
  })

  test('diaryMonth names the month and counts its bad days', () => {
    const days = [
      day('2027-01-02', { feeling: 'bad' }),
      day('2027-01-01'),
      day('2027-01-03', { bloating: true }),
    ]
    expect(diaryMonth('2027-01', days)).toEqual({
      month: '2027-01',
      title: 'January 2027',
      days,
      badDays: 2,
    })
  })
})

describe('calendarWeeks', () => {
  test('lays a month out in weeks that start on Monday', () => {
    // 1 January 2027 is a Friday and the month has 31 days.
    const weeks = calendarWeeks('2027-01')
    expect(weeks[0]).toEqual([null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03'])
    expect(weeks).toHaveLength(5)
    expect(weeks[4]?.[6]).toBe('2027-01-31')
  })

  test('a month that starts on a Monday has no empty places before it', () => {
    expect(calendarWeeks('2027-02')[0]?.[0]).toBe('2027-02-01')
    expect(calendarWeeks('2027-02')).toHaveLength(4)
  })
})
