import { describe, expect, test } from 'vitest'
import { emptyDoc, putRow } from '../../core/doc'
import type { Dish, Doc, Plan } from '../../core/types'
import { emptyListReason } from './emptyList'

const plan: Plan = {
  id: 'plan',
  updatedAt: 1,
  deleted: false,
  kind: 'week',
  startDate: '2027-01-04',
  groups: [{ id: 'group', proteinIds: ['beef'], count: 7 }],
}
const today = '2027-01-06'
const cooked = { kind: 'cooked' as const, on: '2027-01-05' }

function docWith(dishes: number, outcome: Dish['outcome']): Doc {
  let doc = putRow(emptyDoc(), 'plans', plan)
  for (let index = 0; index < dishes; index++) {
    doc = putRow(doc, 'dishes', {
      id: `dish-${index}`,
      updatedAt: 1,
      deleted: false,
      planId: 'plan',
      recipeId: 'stew',
      groupId: 'group',
      outcome,
    })
  }
  return doc
}

describe('emptyListReason', () => {
  test('no dish is chosen yet', () => {
    expect(emptyListReason(docWith(0, null), plan, today)).toBe('no-dishes')
  })

  test('dishes wait to be cooked, but their recipes list no ingredients', () => {
    expect(emptyListReason(docWith(7, null), plan, today)).toBe('no-ingredients')
    expect(emptyListReason(docWith(2, null), plan, today)).toBe('no-ingredients')
  })

  test('the dishes chosen so far are done and some days are still to choose', () => {
    expect(emptyListReason(docWith(2, cooked), plan, today)).toBe('more-to-choose')
  })

  test('every dish is done', () => {
    expect(emptyListReason(docWith(7, cooked), plan, today)).toBe('all-done')
  })

  test('a plan that has ended has nothing left to choose', () => {
    expect(emptyListReason(docWith(2, cooked), plan, '2027-01-11')).toBe('all-done')
  })
})
