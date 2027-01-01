import { describe, expect, test } from 'vitest'
import type { DayNotes } from '../../core/diary'
import { dayTitle, marksOf, notesChanged } from './words'

describe('dayTitle', () => {
  test('names today and yesterday', () => {
    expect(dayTitle('2026-12-31', '2026-12-31')).toBe('Today, Thu 31 Dec')
    expect(dayTitle('2026-12-30', '2026-12-31')).toBe('Yesterday, Wed 30 Dec')
  })

  test('an earlier day of this year is just the day', () => {
    expect(dayTitle('2026-12-29', '2026-12-31')).toBe('Tue 29 Dec')
    expect(dayTitle('2026-01-01', '2026-12-31')).toBe('Thu 1 Jan')
  })

  test('a day of another year says which year', () => {
    expect(dayTitle('2026-12-30', '2027-01-04')).toBe('Wed 30 Dec 2026')
  })

  test('yesterday is yesterday across a new year too', () => {
    expect(dayTitle('2026-12-31', '2027-01-01')).toBe('Yesterday, Thu 31 Dec')
  })
})

describe('marksOf', () => {
  const nothing: DayNotes = {
    feeling: null,
    stomachAche: false,
    bloating: false,
    note: null,
    ate: null,
  }

  test('a day nobody wrote about has no labels', () => {
    expect(marksOf(nothing)).toEqual([])
  })

  test('a note or a line about food is not a label', () => {
    expect(marksOf({ ...nothing, note: 'Slept badly', ate: 'Toast' })).toEqual([])
  })

  test('each feeling has its own words and look', () => {
    expect(marksOf({ ...nothing, feeling: 'good' })).toEqual([{ words: 'Felt good', look: 'good' }])
    expect(marksOf({ ...nothing, feeling: 'so-so' })).toEqual([
      { words: 'Felt so-so', look: 'plain' },
    ])
    expect(marksOf({ ...nothing, feeling: 'bad' })).toEqual([{ words: 'Felt bad', look: 'bad' }])
  })

  test('the feeling comes first, then the stomach ache, then the bloating', () => {
    const day = { ...nothing, feeling: 'good' as const, stomachAche: true, bloating: true }
    expect(marksOf(day).map((mark) => mark.words)).toEqual([
      'Felt good',
      'Stomach ache',
      'Bloating',
    ])
    expect(marksOf({ ...nothing, bloating: true })).toEqual([{ words: 'Bloating', look: 'bad' }])
  })
})

describe('notesChanged', () => {
  const saved: DayNotes = {
    feeling: 'bad',
    stomachAche: false,
    bloating: true,
    note: 'Started around 9pm.',
    ate: null,
  }

  test('nothing typed is no change', () => {
    expect(notesChanged(saved, { ...saved })).toBe(false)
  })

  test('each thing that can be written down counts', () => {
    expect(notesChanged(saved, { ...saved, feeling: null })).toBe(true)
    expect(notesChanged(saved, { ...saved, stomachAche: true })).toBe(true)
    expect(notesChanged(saved, { ...saved, bloating: false })).toBe(true)
    expect(notesChanged(saved, { ...saved, note: 'Started around 10pm.' })).toBe(true)
    expect(notesChanged(saved, { ...saved, ate: 'Toast' })).toBe(true)
  })

  test('text that saves as the same is no change', () => {
    // An emptied box holds "", and the spaces around a text are not saved.
    expect(notesChanged(saved, { ...saved, ate: '' })).toBe(false)
    expect(notesChanged(saved, { ...saved, ate: '  ' })).toBe(false)
    expect(notesChanged(saved, { ...saved, note: ' Started around 9pm. ' })).toBe(false)
  })

  test('something typed and then taken back is no change', () => {
    expect(notesChanged(saved, { ...saved, note: '' })).toBe(true)
    expect(notesChanged(saved, { ...saved, note: saved.note })).toBe(false)
  })
})
