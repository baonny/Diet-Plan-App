import { describe, expect, test } from 'vitest'
import type { DayNotes, DiaryDay } from '../../core/diary'
import { byMonth, calendarWeeks, diaryStart, monthOf, openAtFirst } from './months'

const NOTHING: DayNotes = {
  feeling: null,
  stomachAche: false,
  bloating: false,
  note: null,
  ate: null,
}

function day(date: string, notes: Partial<DayNotes> = {}): DiaryDay {
  return { date, meals: [], notes: { ...NOTHING, ...notes } }
}

describe('diaryStart', () => {
  test('an empty diary lists the last two weeks, today included', () => {
    expect(diaryStart(null, '2027-01-20')).toBe('2027-01-07')
  })

  test('a diary that began lately still lists the last two weeks', () => {
    expect(diaryStart('2027-01-18', '2027-01-20')).toBe('2027-01-07')
    expect(diaryStart('2027-01-07', '2027-01-20')).toBe('2027-01-07')
  })

  test('an older diary starts at its first entry', () => {
    expect(diaryStart('2026-11-03', '2027-01-20')).toBe('2026-11-03')
  })
})

test('monthOf is the year and the month of a day', () => {
  expect(monthOf('2027-01-04')).toBe('2027-01')
})

describe('byMonth', () => {
  test('nothing gives no months', () => {
    expect(byMonth([])).toEqual([])
  })

  test('groups the days by month and keeps the order they came in', () => {
    const days = [day('2027-01-02'), day('2027-01-01'), day('2026-12-31'), day('2026-12-30')]

    expect(byMonth(days)).toEqual([
      { month: '2027-01', title: 'January 2027', days: [days[0], days[1]], badDays: 0 },
      { month: '2026-12', title: 'December 2026', days: [days[2], days[3]], badDays: 0 },
    ])
  })

  test('counts the days of a month that felt bad or came with a stomach ache or bloating', () => {
    const months = byMonth([
      day('2027-01-05', { feeling: 'bad' }),
      day('2027-01-04', { feeling: 'good', bloating: true }),
      day('2027-01-03', { feeling: 'so-so' }),
      day('2027-01-02', { note: 'Fine' }),
      day('2026-12-31', { stomachAche: true }),
    ])

    expect(months.map((month) => month.badDays)).toEqual([2, 1])
  })
})

describe('openAtFirst', () => {
  test('the month of today starts out unfolded', () => {
    expect(openAtFirst('2027-01-20')).toEqual(['2027-01'])
  })

  test('in the first days of a month, the month before is unfolded too', () => {
    expect(openAtFirst('2027-01-06')).toEqual(['2027-01', '2026-12'])
    expect(openAtFirst('2027-01-07')).toEqual(['2027-01'])
  })

  test('the month of the day the diary was opened on is unfolded too', () => {
    expect(openAtFirst('2027-01-20', '2026-10-03')).toEqual(['2027-01', '2026-10'])
    expect(openAtFirst('2027-01-20', '2027-01-03')).toEqual(['2027-01'])
  })
})

describe('calendarWeeks', () => {
  test('lays a month out in weeks that start on Monday', () => {
    // 1 January 2027 is a Friday and the month has 31 days.
    const weeks = calendarWeeks('2027-01')
    expect(weeks[0]).toEqual([null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03'])
    expect(weeks).toHaveLength(5)
    expect(weeks[4]).toEqual([
      '2027-01-25',
      '2027-01-26',
      '2027-01-27',
      '2027-01-28',
      '2027-01-29',
      '2027-01-30',
      '2027-01-31',
    ])
  })

  test('a month that starts on a Monday has no empty places before it', () => {
    expect(calendarWeeks('2027-02')[0]?.[0]).toBe('2027-02-01')
    expect(calendarWeeks('2027-02')).toHaveLength(4)
  })
})
