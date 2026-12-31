import { expect, test } from 'vitest'
import { emptyDoc } from '../../core/doc'
import type { Doc, Plan } from '../../core/types'
import { plansByTime } from './plansByTime'

const TODAY = '2027-01-12'

function plan(id: string, startDate: string, more: Partial<Plan> = {}): Plan {
  return { id, updatedAt: 1, deleted: false, kind: 'week', startDate, groups: [], ...more }
}

function docWith(...plans: Plan[]): Doc {
  return { ...emptyDoc(), plans: Object.fromEntries(plans.map((row) => [row.id, row])) }
}

const ids = (plans: Plan[]) => plans.map(({ id }) => id)

test('sorts the plans into now, coming up and earlier', () => {
  const doc = docWith(
    plan('long-ago', '2026-12-21'),
    plan('last-week', '2027-01-04'),
    plan('this-week', '2027-01-11'),
    plan('this-month', '2027-01-01', { kind: 'month' }),
    plan('next-week', '2027-01-18'),
    plan('in-two-weeks', '2027-01-25'),
  )

  const { now, comingUp, earlier } = plansByTime(doc, TODAY)

  // Running plans: the one started last comes first, as on the home screen.
  expect(ids(now)).toEqual(['this-week', 'this-month'])
  expect(ids(comingUp)).toEqual(['next-week', 'in-two-weeks'])
  expect(ids(earlier)).toEqual(['last-week', 'long-ago'])
})

test('counts a plan as running on its first and on its last day', () => {
  const doc = docWith(plan('a', '2027-01-06'), plan('b', '2027-01-12'))
  const { now, comingUp, earlier } = plansByTime(doc, TODAY)
  expect(ids(now)).toEqual(['b', 'a'])
  expect(comingUp).toEqual([])
  expect(earlier).toEqual([])
})

test('leaves out removed plans', () => {
  const doc = docWith(plan('a', '2027-01-11', { deleted: true }))
  expect(plansByTime(doc, TODAY)).toEqual({ now: [], comingUp: [], earlier: [] })
})
