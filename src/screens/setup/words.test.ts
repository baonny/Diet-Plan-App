import { describe, expect, test } from 'vitest'
import {
  carryWords,
  count,
  daysLeftWords,
  groupHint,
  pickedWords,
  surpriseAllOffWords,
  surpriseOffWords,
  tooManyWords,
} from './words'

describe('count', () => {
  test('uses the plural for every number but one', () => {
    expect(count(0, 'day')).toBe('0 days')
    expect(count(1, 'day')).toBe('1 day')
    expect(count(2, 'day')).toBe('2 days')
  })

  test('takes a plural that is not just the noun with an s', () => {
    expect(count(1, 'dish', 'dishes')).toBe('1 dish')
    expect(count(3, 'dish', 'dishes')).toBe('3 dishes')
  })
})

describe('daysLeftWords', () => {
  test('says how many days still have no protein', () => {
    expect(daysLeftWords(7, 5)).toBe('5 days left to share out')
    expect(daysLeftWords(7, 1)).toBe('1 day left to share out')
  })

  test('says when every day is planned', () => {
    expect(daysLeftWords(7, 0)).toBe('All 7 days planned')
    expect(daysLeftWords(31, 0)).toBe('All 31 days planned')
  })

  test('says how many days to take off when there are too many', () => {
    expect(daysLeftWords(7, -2)).toBe('2 days too many. Take 2 off.')
    expect(daysLeftWords(7, -1)).toBe('1 day too many. Take 1 off.')
  })
})

describe('carryWords', () => {
  test('names the move when every dish is ticked', () => {
    expect(carryWords(3, 0)).toBe('Move 3 dishes')
    expect(carryWords(1, 0)).toBe('Move 1 dish')
  })

  test('names both when some are ticked and some are not', () => {
    expect(carryWords(2, 1)).toBe('Move 2, remove 1')
  })

  test('names the removal when no dish is ticked', () => {
    expect(carryWords(0, 3)).toBe('Remove all 3')
    expect(carryWords(0, 1)).toBe('Remove 1 dish')
  })
})

describe('pickedWords', () => {
  test('says how often a recipe is picked', () => {
    expect(pickedWords(1)).toBe('Picked once.')
    expect(pickedWords(2)).toBe('Picked twice.')
    expect(pickedWords(3)).toBe('Picked 3 times.')
  })
})

describe('groupHint', () => {
  test('says a full group is full, however many recipes fit', () => {
    expect(groupHint(0, 5, 2, true)).toBe('Full. Take one off to swap.')
    expect(groupHint(0, 0, 2, true)).toBe('Full. Take one off to swap.')
  })

  test('does not offer a swap when every dish in the full group is done', () => {
    expect(groupHint(0, 5, 2, false)).toBe('Full.')
  })

  test('says repeats are fine when fewer recipes fit than the group has days', () => {
    expect(groupHint(3, 2, 5, true)).toBe('2 recipes for 5 days. Repeats are fine.')
    expect(groupHint(1, 1, 2, false)).toBe('1 recipe for 2 days. Repeats are fine.')
  })

  test('says nothing when there are recipes enough, none at all, or too many dishes', () => {
    expect(groupHint(2, 5, 5, true)).toBeUndefined()
    expect(groupHint(2, 0, 5, false)).toBeUndefined()
    expect(groupHint(-1, 2, 5, true)).toBeUndefined()
  })
})

describe('tooManyWords', () => {
  test('names the group, what it holds and how many to take off', () => {
    expect(tooManyWords('Chicken', 3, 2)).toBe('Chicken has 3 dishes but only 2 days. Take 1 off.')
    expect(tooManyWords('Beef or Pork', 4, 1)).toBe(
      'Beef or Pork has 4 dishes but only 1 day. Take 3 off.',
    )
  })
})

describe('surpriseOffWords', () => {
  test('a group without room is full, also when it holds too many', () => {
    expect(surpriseOffWords(0, 3)).toBe('This group is full.')
    expect(surpriseOffWords(-1, 3)).toBe('This group is full.')
  })

  test('a group with room but no fitting recipe has nothing to pick from', () => {
    expect(surpriseOffWords(2, 0)).toBe('No recipes to pick from yet.')
  })

  test('is undefined when there is room and something to pick', () => {
    expect(surpriseOffWords(2, 1)).toBeUndefined()
  })
})

describe('surpriseAllOffWords', () => {
  test('a plan with no free day has nothing to fill, also when it holds too many', () => {
    expect(surpriseAllOffWords(0, true)).toBe('Every day has a dish.')
    expect(surpriseAllOffWords(-1, true)).toBe('Every day has a dish.')
  })

  test('free days that no recipe fits have nothing to pick from', () => {
    expect(surpriseAllOffWords(2, false)).toBe('No recipes to pick from yet.')
  })

  test('is undefined when there is a free day and a recipe for it', () => {
    expect(surpriseAllOffWords(2, true)).toBeUndefined()
  })
})
