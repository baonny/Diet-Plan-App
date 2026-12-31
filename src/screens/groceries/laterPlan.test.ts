import { describe, expect, test } from 'vitest'
import { emptyDoc, putRow } from '../../core/doc'
import type { Doc, Plan } from '../../core/types'
import { laterPlan } from './laterPlan'

function plan(id: string, startDate: string, kind: Plan['kind'] = 'week'): Plan {
  return { id, updatedAt: 1, deleted: false, kind, startDate, groups: [] }
}

function docWith(...plans: Plan[]): Doc {
  return plans.reduce((doc, row) => putRow(doc, 'plans', row), emptyDoc())
}

describe('laterPlan', () => {
  const thisWeek = plan('this', '2027-01-04')
  const nextWeek = plan('next', '2027-01-11')

  test('the plan that starts next', () => {
    const doc = docWith(thisWeek, nextWeek, plan('after', '2027-01-18'))
    expect(laterPlan(doc, thisWeek, '2027-01-06')?.id).toBe('next')
  })

  test('none when no plan starts later', () => {
    expect(laterPlan(docWith(thisWeek), thisWeek, '2027-01-06')).toBeNull()
    expect(laterPlan(docWith(thisWeek, nextWeek), nextWeek, '2027-01-06')).toBeNull()
  })

  test('a deleted plan does not count', () => {
    const doc = docWith(thisWeek, { ...nextWeek, deleted: true })
    expect(laterPlan(doc, thisWeek, '2027-01-06')).toBeNull()
  })

  test('none when the plan that starts next is over already', () => {
    const month = plan('month', '2027-01-01', 'month')
    const doc = docWith(month, thisWeek)
    expect(laterPlan(doc, month, '2027-01-10')?.id).toBe('this')
    expect(laterPlan(doc, month, '2027-01-20')).toBeNull()
  })
})
