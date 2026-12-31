import { describe, expect, test } from 'vitest'
import { emptyDoc } from '../../core/doc'
import type { Plan } from '../../core/types'
import { addedWords, cookedTimes, countOf, dayWords, feelingLine, planWords } from './words'

describe('countOf', () => {
  test('gives the noun an s unless there is one', () => {
    expect(countOf(1, 'recipe')).toBe('1 recipe')
    expect(countOf(0, 'recipe')).toBe('0 recipes')
    expect(countOf(6, 'recipe')).toBe('6 recipes')
  })
})

describe('cookedTimes', () => {
  test('says how often a recipe was cooked', () => {
    expect(cookedTimes(0)).toBe('Not cooked yet')
    expect(cookedTimes(1)).toBe('Cooked once')
    expect(cookedTimes(6)).toBe('Cooked 6 times')
  })
})

describe('feelingLine', () => {
  test('says nothing while no day the recipe was eaten felt bad', () => {
    expect(feelingLine({ days: 0, badDays: 0 })).toBeNull()
    expect(feelingLine({ days: 5, badDays: 0 })).toBeNull()
  })

  test('says on how many of the days it was eaten the person felt bad', () => {
    expect(feelingLine({ days: 5, badDays: 2 })).toBe(
      'You felt bad on 2 of the 5 days you ate this.',
    )
    expect(feelingLine({ days: 5, badDays: 1 })).toBe(
      'You felt bad on 1 of the 5 days you ate this.',
    )
  })

  test('reads well when every day was a bad one', () => {
    expect(feelingLine({ days: 1, badDays: 1 })).toBe('You felt bad on the one day you ate this.')
    expect(feelingLine({ days: 3, badDays: 3 })).toBe('You felt bad on all 3 days you ate this.')
  })
})

describe('dayWords', () => {
  test('names a day of this year without the year', () => {
    expect(dayWords('2027-01-04', '2027-03-01')).toBe('Mon 4 Jan')
  })

  test('adds the year to a day of another year', () => {
    expect(dayWords('2026-12-28', '2027-03-01')).toBe('Mon 28 Dec 2026')
  })
})

describe('planWords and addedWords', () => {
  const beef = { id: 'g1', proteinIds: ['beef'], count: 3 }
  const either = { id: 'g2', proteinIds: ['chicken', 'tofu'], count: 4 }
  const plan = (startDate: string): Plan => ({
    id: startDate,
    updatedAt: 1,
    deleted: false,
    kind: 'week',
    startDate,
    groups: [beef, either],
  })

  test('calls the plan in use "this plan" and a later one by its days', () => {
    expect(planWords(plan('2027-01-04'), '2027-01-06')).toBe('this plan')
    expect(planWords(plan('2027-01-04'), '2027-01-04')).toBe('this plan')
    expect(planWords(plan('2027-01-11'), '2027-01-06')).toBe('the plan of 11–17 Jan')
  })

  test('says which plan and which days a recipe was added to', () => {
    const doc = emptyDoc()
    expect(addedWords(doc, { plan: plan('2027-01-04'), group: beef }, '2027-01-06')).toBe(
      'Added to this plan, on a Beef day',
    )
    expect(addedWords(doc, { plan: plan('2027-01-11'), group: either }, '2027-01-06')).toBe(
      'Added to the plan of 11–17 Jan, on a Chicken or Tofu day',
    )
  })
})
