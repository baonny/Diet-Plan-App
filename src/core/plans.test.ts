import { describe, expect, test } from 'vitest'
import { carriedDishes } from './dishes'
import { emptyDoc, parseDoc, planDishes, putRow } from './doc'
import {
  canChangeGroups,
  canRemovePlan,
  canRestorePlan,
  carrySource,
  changePlanGroups,
  clearLeftDishes,
  createPlan,
  currentPlan,
  daysLeft,
  defaultStartDate,
  findPlan,
  groupLabel,
  hasEnded,
  homePlan,
  leftToChoose,
  leftoversNote,
  nextPlan,
  placesFor,
  planLabel,
  planLastDay,
  planLength,
  planProgress,
  plansNewestFirst,
  plansToAddTo,
  previousPlan,
  removePlan,
  removePlanForGood,
  removedPlans,
  restorePlan,
  suggestedGroups,
  takeOffPlan,
  uncookedDishes,
} from './plans'
import type { Ctx, Dish, Doc, Group, Outcome, Plan, PlanKind, Protein, Recipe } from './types'

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

function recipe(id: string, mainProteinId: string, more: Partial<Recipe> = {}): Recipe {
  return {
    id,
    updatedAt: 1,
    deleted: false,
    name: id,
    mainProteinId,
    otherProteinIds: [],
    ingredients: [],
    steps: [],
    link: null,
    photoId: null,
    ...more,
  }
}

function group(id: string, count: number, ...proteinIds: string[]): Group {
  return { id, proteinIds, count }
}

function plan(id: string, kind: PlanKind, startDate: string, more: Partial<Plan> = {}): Plan {
  return { id, updatedAt: 1, deleted: false, kind, startDate, groups: [], ...more }
}

function dish(id: string, planId: string, recipeId: string, more: Partial<Dish> = {}): Dish {
  return {
    id,
    updatedAt: 1,
    deleted: false,
    planId,
    recipeId,
    groupId: null,
    outcome: null,
    ...more,
  }
}

const cooked: Outcome = { kind: 'cooked', on: '2027-01-05' }

function leftoversOf(fromRecipeId: string): Outcome {
  return { kind: 'leftovers', on: '2027-01-06', fromRecipeId }
}

/** Every doc the tests build is frozen, so any attempt to change one fails the test. */
function docWith(rows: {
  proteins?: Protein[]
  recipes?: Recipe[]
  plans?: Plan[]
  dishes?: Dish[]
}): Doc {
  let doc = emptyDoc()
  for (const row of rows.proteins ?? []) doc = putRow(doc, 'proteins', row)
  for (const row of rows.recipes ?? []) doc = putRow(doc, 'recipes', row)
  for (const row of rows.plans ?? []) doc = putRow(doc, 'plans', row)
  for (const row of rows.dishes ?? []) doc = putRow(doc, 'dishes', row)
  return deepFreeze(doc)
}

function testCtx(): Ctx {
  let count = 0
  return { stamp: 99, today: '2027-01-11', newId: () => `new-${++count}` }
}

/** Hands out g1, g2, g3 and so on. */
function groupIds(): () => string {
  let count = 0
  return () => `g${++count}`
}

function ids(rows: { id: string }[]): string[] {
  return rows.map((row) => row.id)
}

const sixBeef = [group('g1', 6, 'beef')]
const sevenBeef = [group('g1', 7, 'beef')]

/** The command that sets up the week of 11 January. */
function planNextWeek(carryOver: string[], drop: string[], groups = sixBeef) {
  return createPlan({ id: 'next', kind: 'week', startDate: '2027-01-11', groups, carryOver, drop })
}

const recipes = [
  recipe('stew', 'beef'),
  recipe('burger', 'beef'),
  recipe('roast', 'chicken'),
  recipe('mapo', 'tofu'),
  recipe('salmon', 'fish'),
  recipe('ribs', 'pork'),
]

describe('plan dates', () => {
  test('a week plan holds 7 dishes and a month plan one for each of its days', () => {
    expect(planLength(plan('w', 'week', '2027-01-04'))).toBe(7)
    expect(planLength(plan('m', 'month', '2027-02-01'))).toBe(28)
    expect(planLength(plan('m', 'month', '2027-01-15'))).toBe(31)
  })

  test('the last day and the label follow from the start date', () => {
    const week = plan('w', 'week', '2027-01-04')
    expect(planLastDay(week)).toBe('2027-01-10')
    expect(planLabel(week)).toBe('4–10 Jan')

    const month = plan('m', 'month', '2027-01-15')
    expect(planLastDay(month)).toBe('2027-02-14')
    expect(planLabel(month)).toBe('15 Jan – 14 Feb')
  })

  test('the label names the year of a plan that has no day in this year', () => {
    const lastYear = plan('w', 'week', '2026-01-05')
    expect(planLabel(lastYear, '2027-01-06')).toBe('5–11 Jan 2026')
    expect(planLabel(lastYear, '2026-12-31')).toBe('5–11 Jan')

    const overNewYear = plan('w', 'week', '2026-12-28')
    expect(planLabel(overNewYear, '2026-12-30')).toBe('28 Dec – 3 Jan')
    expect(planLabel(overNewYear, '2027-01-02')).toBe('28 Dec – 3 Jan')
    expect(planLabel(overNewYear, '2028-01-02')).toBe('28 Dec – 3 Jan 2027')
  })
})

describe('plansNewestFirst', () => {
  test('lists the plans by start date, latest first, without the removed ones', () => {
    const doc = docWith({
      plans: [
        plan('jan-4', 'week', '2027-01-04'),
        plan('jan-18', 'week', '2027-01-18'),
        plan('removed', 'week', '2027-01-25', { deleted: true }),
        plan('dec-28', 'month', '2026-12-28'),
        plan('jan-11', 'week', '2027-01-11'),
      ],
    })
    expect(ids(plansNewestFirst(doc))).toEqual(['jan-18', 'jan-11', 'jan-4', 'dec-28'])
  })

  test('of two plans starting the same day, the one changed last comes first', () => {
    const doc = docWith({
      plans: [
        plan('changed-first', 'week', '2027-01-04', { updatedAt: 3 }),
        plan('changed-last', 'month', '2027-01-04', { updatedAt: 8 }),
      ],
    })
    expect(ids(plansNewestFirst(doc))).toEqual(['changed-last', 'changed-first'])
  })
})

describe('currentPlan', () => {
  const doc = docWith({
    plans: [plan('jan-4', 'week', '2027-01-04'), plan('jan-18', 'week', '2027-01-18')],
  })

  test('is the plan whose dates cover today, first and last day included', () => {
    expect(currentPlan(doc, '2027-01-04')?.id).toBe('jan-4')
    expect(currentPlan(doc, '2027-01-10')?.id).toBe('jan-4')
    expect(currentPlan(doc, '2027-01-21')?.id).toBe('jan-18')
  })

  test('is null before, between and after the plans', () => {
    expect(currentPlan(doc, '2027-01-03')).toBeNull()
    expect(currentPlan(doc, '2027-01-11')).toBeNull()
    expect(currentPlan(doc, '2027-01-25')).toBeNull()
    expect(currentPlan(emptyDoc(), '2027-01-04')).toBeNull()
  })

  test('when plans overlap, it is the one that started most recently', () => {
    const overlapping = docWith({
      plans: [
        plan('month', 'month', '2027-01-01'),
        plan('jan-9', 'week', '2027-01-09'),
        plan('jan-7', 'week', '2027-01-07'),
      ],
    })
    expect(currentPlan(overlapping, '2027-01-06')?.id).toBe('month')
    expect(currentPlan(overlapping, '2027-01-08')?.id).toBe('jan-7')
    expect(currentPlan(overlapping, '2027-01-13')?.id).toBe('jan-9')
    expect(currentPlan(overlapping, '2027-01-15')?.id).toBe('jan-9')
    expect(currentPlan(overlapping, '2027-01-16')?.id).toBe('month')
  })

  test('a removed plan is never the current one', () => {
    const removed = docWith({
      plans: [
        plan('month', 'month', '2027-01-01'),
        plan('removed', 'week', '2027-01-04', { deleted: true }),
      ],
    })
    expect(currentPlan(removed, '2027-01-05')?.id).toBe('month')
  })
})

describe('previousPlan', () => {
  const doc = docWith({
    plans: [
      plan('jan-4', 'week', '2027-01-04'),
      plan('jan-11', 'week', '2027-01-11'),
      plan('removed', 'week', '2027-01-18', { deleted: true }),
      plan('feb-1', 'week', '2027-02-01'),
    ],
  })

  test('of the plans that start on or before the given day, is the one that ends last', () => {
    expect(previousPlan(doc, '2027-01-10')?.id).toBe('jan-4')
    expect(previousPlan(doc, '2027-01-11')?.id).toBe('jan-11')
    expect(previousPlan(doc, '2027-03-01')?.id).toBe('feb-1')
  })

  test('skips removed plans', () => {
    expect(previousPlan(doc, '2027-01-25')?.id).toBe('jan-11')
  })

  test('is null when no plan starts that early', () => {
    expect(previousPlan(doc, '2027-01-03')).toBeNull()
    expect(previousPlan(emptyDoc(), '2027-01-11')).toBeNull()
  })

  test('when plans overlap, is the one that was in use last, not the one that started last', () => {
    const overlapping = docWith({
      plans: [plan('month', 'month', '2027-01-01'), plan('week', 'week', '2027-01-04')],
    })
    expect(previousPlan(overlapping, '2027-02-01')?.id).toBe('month')
    expect(previousPlan(overlapping, '2027-01-03')?.id).toBe('month')
  })
})

describe('defaultStartDate', () => {
  const doc = docWith({
    plans: [
      plan('month', 'month', '2027-01-01'),
      plan('week', 'week', '2027-01-11'),
      plan('removed', 'week', '2027-03-01', { deleted: true }),
    ],
  })

  test('is the day after the plan that ends latest, not the one that starts latest', () => {
    expect(defaultStartDate(doc, '2027-01-12')).toBe('2027-02-01')
  })

  test('is tomorrow when the last plan ends today', () => {
    expect(defaultStartDate(doc, '2027-01-31')).toBe('2027-02-01')
  })

  test('is today when every plan has ended, or there is no plan yet', () => {
    expect(defaultStartDate(doc, '2027-02-01')).toBe('2027-02-01')
    expect(defaultStartDate(doc, '2027-02-20')).toBe('2027-02-20')
    expect(defaultStartDate(emptyDoc(), '2027-01-12')).toBe('2027-01-12')
  })
})

describe('uncookedDishes', () => {
  test('lists the dishes of the plan that still wait to be cooked', () => {
    const doc = docWith({
      dishes: [
        dish('waiting', 'p', 'stew'),
        dish('cooked', 'p', 'stew', { outcome: cooked }),
        dish('swapped', 'p', 'stew', { outcome: leftoversOf('roast') }),
        dish('removed', 'p', 'stew', { deleted: true }),
        dish('other-plan', 'other', 'stew'),
        dish('also-waiting', 'p', 'roast', { groupId: 'g' }),
      ],
    })
    expect(ids(uncookedDishes(doc, 'p'))).toEqual(['waiting', 'also-waiting'])
  })
})

describe('suggestedGroups', () => {
  test('copies the protein counts of the previous plan under fresh ids', () => {
    const doc = docWith({
      plans: [
        plan('last', 'week', '2027-01-04', {
          groups: [group('a', 3, 'beef'), group('b', 4, 'chicken', 'tofu')],
        }),
      ],
    })
    expect(suggestedGroups(doc, 'week', '2027-01-11', [], groupIds())).toEqual([
      group('g1', 3, 'beef'),
      group('g2', 4, 'chicken', 'tofu'),
    ])
  })

  test('prefers the last plan of the same kind to a newer plan of the other kind', () => {
    const doc = docWith({
      plans: [
        plan('old-week', 'week', '2027-01-04', { groups: [group('a', 7, 'beef')] }),
        plan('week', 'week', '2027-01-11', { groups: [group('b', 7, 'pork')] }),
        plan('month', 'month', '2027-01-18', { groups: [group('c', 31, 'fish')] }),
        plan('later-week', 'week', '2027-03-01', { groups: [group('d', 7, 'tofu')] }),
      ],
    })
    expect(suggestedGroups(doc, 'week', '2027-02-18', [], groupIds())).toEqual([
      group('g1', 7, 'pork'),
    ])
    expect(suggestedGroups(doc, 'month', '2027-02-18', [], groupIds())).toEqual([
      group('g1', 31, 'fish'),
    ])
  })

  test('falls back on the last plan of any kind, and on no groups when there is no plan', () => {
    const doc = docWith({
      plans: [plan('week', 'week', '2027-01-04', { groups: [group('a', 7, 'beef')] })],
    })
    expect(suggestedGroups(doc, 'month', '2027-01-11', [], groupIds())).toEqual([
      group('g1', 7, 'beef'),
    ])
    expect(suggestedGroups(doc, 'week', '2027-01-03', [], groupIds())).toEqual([])
    expect(suggestedGroups(emptyDoc(), 'week', '2027-01-11', [], groupIds())).toEqual([])
  })

  test('leaves out removed proteins, and groups left with no protein', () => {
    const doc = docWith({
      proteins: [{ id: 'tofu', updatedAt: 5, deleted: true, name: 'Tofu' }],
      plans: [
        plan('last', 'week', '2027-01-04', {
          groups: [group('a', 2, 'tofu'), group('b', 5, 'chicken', 'tofu')],
        }),
      ],
    })
    expect(suggestedGroups(doc, 'week', '2027-01-11', [], groupIds())).toEqual([
      group('g1', 5, 'chicken'),
    ])
  })

  describe('with dishes carried over', () => {
    const doc = docWith({
      recipes,
      plans: [
        plan('last', 'week', '2027-01-04', {
          groups: [
            group('a', 3, 'chicken', 'tofu', 'fish'),
            group('b', 2, 'chicken'),
            group('c', 1, 'beef', 'pork'),
            group('d', 1, 'beef', 'fish'),
          ],
        }),
      ],
      dishes: [
        dish('roast-1', 'last', 'roast'),
        dish('roast-2', 'last', 'roast'),
        dish('roast-3', 'last', 'roast'),
        dish('stew', 'last', 'stew'),
        dish('ribs', 'last', 'ribs'),
        dish('no-recipe', 'last', 'nope'),
      ],
    })

    test('a carried dish takes a day off the most specific group that allows its protein', () => {
      expect(suggestedGroups(doc, 'week', '2027-01-11', ['roast-1'], groupIds())).toEqual([
        group('g1', 3, 'chicken', 'tofu', 'fish'),
        group('g2', 1, 'chicken'),
        group('g3', 1, 'beef', 'pork'),
        group('g4', 1, 'beef', 'fish'),
      ])
    })

    test('a group that runs out of days stays, with none, and the next dish uses a wider group', () => {
      const carried = ['roast-1', 'roast-2', 'roast-3']
      expect(suggestedGroups(doc, 'week', '2027-01-11', carried, groupIds())).toEqual([
        group('g1', 2, 'chicken', 'tofu', 'fish'),
        group('g2', 0, 'chicken'),
        group('g3', 1, 'beef', 'pork'),
        group('g4', 1, 'beef', 'fish'),
      ])
    })

    test('of two equally specific groups, the first one gives up the day', () => {
      expect(suggestedGroups(doc, 'week', '2027-01-11', ['stew'], groupIds())).toEqual([
        group('g1', 3, 'chicken', 'tofu', 'fish'),
        group('g2', 2, 'chicken'),
        group('g3', 0, 'beef', 'pork'),
        group('g4', 1, 'beef', 'fish'),
      ])
    })

    test('carried dishes are taken off in the order given', () => {
      expect(suggestedGroups(doc, 'week', '2027-01-11', ['ribs', 'stew'], groupIds())).toEqual([
        group('g1', 3, 'chicken', 'tofu', 'fish'),
        group('g2', 2, 'chicken'),
        group('g3', 0, 'beef', 'pork'),
        group('g4', 0, 'beef', 'fish'),
      ])
    })

    test('a carried dish that fits no group changes nothing', () => {
      const noPorkGroup = docWith({
        recipes,
        plans: [plan('last', 'week', '2027-01-04', { groups: [group('a', 7, 'chicken')] })],
        dishes: [dish('ribs', 'last', 'ribs'), dish('no-recipe', 'last', 'nope')],
      })
      const carried = ['ribs', 'no-recipe', 'no-such-dish']
      expect(suggestedGroups(noPorkGroup, 'week', '2027-01-11', carried, groupIds())).toEqual([
        group('g1', 7, 'chicken'),
      ])
    })

    test('a group counts as more specific once its removed proteins are gone', () => {
      const withRemoved = docWith({
        proteins: [
          { id: 'tofu', updatedAt: 5, deleted: true, name: 'Tofu' },
          { id: 'pork', updatedAt: 5, deleted: true, name: 'Pork' },
        ],
        recipes,
        plans: [
          plan('last', 'week', '2027-01-04', {
            groups: [group('a', 2, 'chicken', 'fish'), group('b', 5, 'chicken', 'tofu', 'pork')],
          }),
        ],
        dishes: [dish('roast', 'last', 'roast')],
      })
      expect(suggestedGroups(withRemoved, 'week', '2027-01-11', ['roast'], groupIds())).toEqual([
        group('g1', 2, 'chicken', 'fish'),
        group('g2', 4, 'chicken'),
      ])
    })
  })
})

describe('daysLeft', () => {
  const groups = [group('a', 3, 'beef'), group('b', 2, 'chicken', 'tofu')]

  test('is what is left of the plan after the counts and the carried dishes', () => {
    expect(daysLeft('week', '2027-01-04', [], 0)).toBe(7)
    expect(daysLeft('week', '2027-01-04', groups, 0)).toBe(2)
    expect(daysLeft('week', '2027-01-04', groups, 2)).toBe(0)
  })

  test('goes below zero when too many days are handed out', () => {
    expect(daysLeft('week', '2027-01-04', groups, 3)).toBe(-1)
  })

  test('a month plan has as many days as its month', () => {
    expect(daysLeft('month', '2027-02-01', groups, 0)).toBe(23)
    expect(daysLeft('month', '2027-01-15', groups, 1)).toBe(25)
  })
})

describe('createPlan', () => {
  const before = docWith({
    recipes,
    plans: [plan('last', 'week', '2027-01-04', { groups: [group('a', 7, 'beef')] })],
    dishes: [
      dish('carry-me', 'last', 'stew', { groupId: 'a' }),
      dish('drop-me', 'last', 'burger', { groupId: 'a' }),
      dish('leave-me', 'last', 'stew', { groupId: 'a' }),
      dish('cooked', 'last', 'stew', { groupId: 'a', outcome: cooked }),
      dish('swapped', 'last', 'stew', { groupId: 'a', outcome: leftoversOf('roast') }),
      dish('removed', 'last', 'stew', { groupId: 'a', deleted: true }),
    ],
  })

  test('writes the plan row', () => {
    const after = planNextWeek([], [], sevenBeef)(before, testCtx())
    expect(after.plans.next).toEqual({
      id: 'next',
      updatedAt: 99,
      deleted: false,
      kind: 'week',
      startDate: '2027-01-11',
      groups: sevenBeef,
    })
    expect(after.dishes).toBe(before.dishes)
  })

  test('moves a carried dish into the group of its protein, which gets one more day', () => {
    const after = planNextWeek(['carry-me'], [])(before, testCtx())
    expect(after.dishes['carry-me']).toEqual({
      ...before.dishes['carry-me'],
      planId: 'next',
      groupId: 'g1',
      carriedFrom: {
        planId: before.dishes['carry-me']?.planId,
        groupId: before.dishes['carry-me']?.groupId,
      },
      updatedAt: 99,
    })
    expect(after.plans.next?.groups).toEqual(sevenBeef)
    expect(ids(uncookedDishes(after, 'next'))).toEqual(['carry-me'])
    expect(ids(uncookedDishes(after, 'last'))).toEqual(['drop-me', 'leave-me'])
  })

  test('removes the dropped dishes and leaves the others where they are', () => {
    const after = planNextWeek(['carry-me'], ['drop-me'])(before, testCtx())
    expect(after.dishes['drop-me']).toEqual({
      ...before.dishes['drop-me'],
      deleted: true,
      updatedAt: 99,
    })
    expect(ids(uncookedDishes(after, 'last'))).toEqual(['leave-me'])
    expect(after.dishes['leave-me']).toBe(before.dishes['leave-me'])
  })

  test('ignores dishes that were cooked, swapped for leftovers or removed, and unknown ids', () => {
    const done = ['cooked', 'swapped', 'removed', 'no-such-dish']
    expect(planNextWeek(done, [], sevenBeef)(before, testCtx()).dishes).toEqual(before.dishes)
    expect(planNextWeek([], done, sevenBeef)(before, testCtx()).dishes).toEqual(before.dishes)
  })

  describe('placing carried dishes', () => {
    const groups = [
      group('flex', 3, 'chicken', 'tofu', 'fish'),
      group('chicken', 0, 'chicken'),
      group('beef', 1, 'beef'),
      group('pork', 0, 'pork'),
    ]
    const leftOver = docWith({
      recipes,
      plans: [plan('last', 'week', '2027-01-04')],
      dishes: [
        dish('roast', 'last', 'roast', { groupId: 'x' }),
        dish('salmon', 'last', 'salmon', { groupId: 'x' }),
        dish('mapo', 'last', 'mapo', { groupId: 'x' }),
        dish('ribs', 'last', 'ribs', { groupId: 'x' }),
        dish('no-recipe', 'last', 'nope', { groupId: 'x' }),
      ],
    })

    test('each goes to the group that allows its protein and the fewest others', () => {
      const carried = ['roast', 'salmon', 'mapo']
      const after = planNextWeek(carried, [], groups)(leftOver, testCtx())
      expect(after.dishes.roast?.groupId).toBe('chicken')
      expect(after.dishes.salmon?.groupId).toBe('flex')
      expect(after.dishes.mapo?.groupId).toBe('flex')
    })

    test('the plan keeps each count plus the dishes placed there, and no group without days', () => {
      const carried = ['roast', 'salmon', 'mapo']
      const after = planNextWeek(carried, [], groups)(leftOver, testCtx())
      expect(after.plans.next?.groups).toEqual([
        group('flex', 5, 'chicken', 'tofu', 'fish'),
        group('chicken', 1, 'chicken'),
        group('beef', 1, 'beef'),
      ])
    })

    test('a dish that fits no group stays outside the groups and uses a day by itself', () => {
      const noPork = [group('flex', 5, 'chicken', 'tofu', 'fish')]
      const after = planNextWeek(['ribs', 'no-recipe'], [], noPork)(leftOver, testCtx())
      expect(after.dishes.ribs).toMatchObject({ planId: 'next', groupId: null })
      expect(after.dishes['no-recipe']).toMatchObject({ planId: 'next', groupId: null })
      expect(after.plans.next?.groups).toEqual(noPork)
    })
  })

  test('saves nothing when the counts and the moved dishes do not add up to its days', () => {
    expect(planNextWeek([], [])(before, testCtx())).toBe(before)
    expect(planNextWeek([], [], [group('g1', 20, 'beef')])(before, testCtx())).toBe(before)
    expect(planNextWeek(['carry-me'], ['drop-me'], sevenBeef)(before, testCtx())).toBe(before)
  })

  test('saves nothing when a dish to carry over was ticked off in the meantime', () => {
    expect(planNextWeek(['cooked'], ['drop-me'])(before, testCtx())).toBe(before)
  })

  test('saves nothing when the plan breaks the data shapes, as sync could not read it back', () => {
    const noProtein = [group('g1', 6)]
    const lessThanNone = [group('g1', -1, 'beef'), group('g2', 8, 'pork')]
    expect(planNextWeek(['carry-me'], ['drop-me'], noProtein)(before, testCtx())).toBe(before)
    expect(planNextWeek([], ['drop-me'], lessThanNone)(before, testCtx())).toBe(before)

    const noDate = createPlan({
      id: 'next',
      kind: 'week',
      startDate: '',
      groups: sevenBeef,
      carryOver: [],
      drop: [],
    })
    expect(noDate(before, testCtx())).toBe(before)
  })

  test('what it saves can be read back', () => {
    const after = planNextWeek(['carry-me'], ['drop-me'])(before, testCtx())
    expect(parseDoc(JSON.parse(JSON.stringify(after)))).toEqual({ ok: true, doc: after })
  })

  test('after a carry-over, the plan that follows is offered the usual counts again', () => {
    const usual = [
      group('beef', 1, 'beef'),
      group('chicken', 1, 'chicken'),
      group('flex', 5, 'chicken', 'tofu', 'fish'),
    ]
    const first = docWith({
      recipes,
      plans: [plan('last', 'week', '2027-01-04', { groups: usual })],
      dishes: [
        dish('roast', 'last', 'roast', { groupId: 'chicken' }),
        dish('salmon', 'last', 'salmon', { groupId: 'flex' }),
        dish('mapo', 'last', 'mapo', { groupId: 'flex' }),
      ],
    })
    const carried = ['roast', 'salmon', 'mapo']
    const shown = suggestedGroups(first, 'week', '2027-01-11', carried, groupIds())
    expect(shown.map(({ count }) => count)).toEqual([1, 0, 3])

    const second = planNextWeek(carried, [], shown)(first, testCtx())
    expect(suggestedGroups(second, 'week', '2027-01-18', [], groupIds())).toEqual([
      group('g1', 1, 'beef'),
      group('g2', 1, 'chicken'),
      group('g3', 5, 'chicken', 'tofu', 'fish'),
    ])
  })
})

describe('removePlan and restorePlan', () => {
  const before = docWith({
    plans: [plan('p', 'week', '2027-01-04')],
    dishes: [dish('d', 'p', 'stew')],
  })

  test('removing hides the plan but keeps its dishes, and restoring brings it back', () => {
    const removed = removePlan('p')(before, testCtx())
    expect(removed.plans.p).toEqual({ ...before.plans.p, deleted: true, updatedAt: 99 })
    expect(plansNewestFirst(removed)).toEqual([])
    expect(ids(uncookedDishes(removed, 'p'))).toEqual(['d'])

    const restored = restorePlan('p')(removed, { ...testCtx(), stamp: 120 })
    expect(restored.plans.p).toEqual({ ...before.plans.p, updatedAt: 120 })
    expect(ids(plansNewestFirst(restored))).toEqual(['p'])
  })

  test('change nothing when there is nothing to do', () => {
    const removed = removePlan('p')(before, testCtx())
    expect(removePlan('p')(removed, testCtx())).toBe(removed)
    expect(restorePlan('p')(before, testCtx())).toBe(before)
    expect(removePlan('no-such-plan')(before, testCtx())).toBe(before)
    expect(restorePlan('no-such-plan')(before, testCtx())).toBe(before)
  })
})

describe('leftoversNote', () => {
  test('the protein eaten instead is extra, the protein of the dropped dish is missed', () => {
    const doc = docWith({
      recipes,
      dishes: [dish('d', 'p', 'stew', { outcome: leftoversOf('roast') })],
    })
    expect(leftoversNote(doc, 'p')).toEqual({
      extra: [{ proteinId: 'chicken', count: 1 }],
      missed: [{ proteinId: 'beef', count: 1 }],
    })
  })

  test('the same protein on both sides cancels out', () => {
    const doc = docWith({
      recipes,
      dishes: [
        dish('same-swap', 'p', 'stew', { outcome: leftoversOf('burger') }),
        dish('there', 'p', 'salmon', { outcome: leftoversOf('mapo') }),
        dish('and-back', 'p', 'mapo', { outcome: leftoversOf('salmon') }),
      ],
    })
    expect(leftoversNote(doc, 'p')).toEqual({ extra: [], missed: [] })
  })

  test('adds up every swap of the plan and orders each list by protein name', () => {
    const doc = docWith({
      proteins: [{ id: 'beef', updatedAt: 5, deleted: false, name: 'Wagyu' }],
      recipes,
      dishes: [
        dish('d1', 'p', 'salmon', { outcome: leftoversOf('mapo') }),
        dish('d2', 'p', 'stew', { outcome: leftoversOf('roast') }),
        dish('d3', 'p', 'burger', { outcome: leftoversOf('roast') }),
      ],
    })
    expect(leftoversNote(doc, 'p')).toEqual({
      extra: [
        { proteinId: 'chicken', count: 2 },
        { proteinId: 'tofu', count: 1 },
      ],
      missed: [
        { proteinId: 'fish', count: 1 },
        { proteinId: 'beef', count: 2 },
      ],
    })
  })

  test('skips a side whose recipe is missing', () => {
    const doc = docWith({
      recipes,
      dishes: [
        dish('d1', 'p', 'no-such-recipe', { outcome: leftoversOf('roast') }),
        dish('d2', 'p', 'stew', { outcome: leftoversOf('no-such-recipe') }),
      ],
    })
    expect(leftoversNote(doc, 'p')).toEqual({
      extra: [{ proteinId: 'chicken', count: 1 }],
      missed: [{ proteinId: 'beef', count: 1 }],
    })
  })

  test('still counts recipes and proteins that were removed since', () => {
    const doc = docWith({
      proteins: [{ id: 'chicken', updatedAt: 5, deleted: true, name: 'Chicken' }],
      recipes: [recipe('stew', 'beef', { deleted: true }), recipe('roast', 'chicken')],
      dishes: [dish('d', 'p', 'stew', { outcome: leftoversOf('roast') })],
    })
    expect(leftoversNote(doc, 'p')).toEqual({
      extra: [{ proteinId: 'chicken', count: 1 }],
      missed: [{ proteinId: 'beef', count: 1 }],
    })
  })

  test('only counts leftovers eaten in this plan, on dishes still in it', () => {
    const doc = docWith({
      recipes,
      dishes: [
        dish('cooked', 'p', 'stew', { outcome: cooked }),
        dish('waiting', 'p', 'stew'),
        dish('removed', 'p', 'stew', { outcome: leftoversOf('roast'), deleted: true }),
        dish('other-plan', 'other', 'stew', { outcome: leftoversOf('roast') }),
      ],
    })
    expect(leftoversNote(doc, 'p')).toEqual({ extra: [], missed: [] })
  })
})

describe('planProgress', () => {
  const week = plan('p', 'week', '2027-01-04')

  test('counts the dishes picked, cooked, swapped for leftovers, eaten out and still to cook', () => {
    const doc = docWith({
      plans: [week],
      dishes: [
        dish('a', 'p', 'stew', { outcome: cooked }),
        dish('b', 'p', 'stew', { outcome: cooked }),
        dish('c', 'p', 'stew', { outcome: leftoversOf('roast') }),
        dish('d', 'p', 'stew'),
        dish('e', 'p', 'stew', { outcome: { kind: 'ateOut', on: '2027-01-07', what: null } }),
        dish('removed', 'p', 'stew', { deleted: true }),
        dish('other-plan', 'other', 'stew'),
      ],
    })
    expect(planProgress(doc, week)).toEqual({
      days: 7,
      picked: 5,
      cooked: 2,
      leftovers: 1,
      ateOut: 1,
      toCook: 1,
    })
  })

  test('an empty plan has nothing picked yet', () => {
    const month = plan('m', 'month', '2027-02-01')
    expect(planProgress(docWith({ plans: [month] }), month)).toEqual({
      days: 28,
      picked: 0,
      cooked: 0,
      leftovers: 0,
      ateOut: 0,
      toCook: 0,
    })
  })

  test('copes with a plan that holds more dishes than days after a sync', () => {
    const dishes = Array.from({ length: 9 }, (_, index) => dish(`d${index}`, 'p', 'stew'))
    expect(planProgress(docWith({ plans: [week], dishes }), week)).toMatchObject({
      days: 7,
      picked: 9,
      toCook: 9,
    })
  })
})

describe('what a function is given', () => {
  test('every command returns a new doc and leaves what it was given alone', () => {
    const before = docWith({
      recipes,
      plans: [
        plan('last', 'week', '2027-01-04'),
        plan('gone', 'week', '2026-12-28', { deleted: true }),
      ],
      dishes: [dish('carry-me', 'last', 'stew'), dish('drop-me', 'last', 'roast')],
    })
    const untouched = structuredClone(before)
    const carryOver = deepFreeze(['carry-me'])
    const drop = deepFreeze(['drop-me'])
    const groups = deepFreeze([group('g1', 6, 'beef')])
    const commands = [
      planNextWeek(carryOver, drop, groups),
      removePlan('last'),
      restorePlan('gone'),
    ]

    for (const command of commands) {
      expect(command(before, testCtx())).not.toBe(before)
    }
    expect(before).toEqual(untouched)
  })

  test('suggestedGroups leaves the previous plan and the carried list alone', () => {
    const doc = docWith({
      recipes,
      plans: [plan('last', 'week', '2027-01-04', { groups: [group('a', 7, 'beef')] })],
      dishes: [dish('stew', 'last', 'stew')],
    })
    const carried = deepFreeze(['stew'])
    expect(suggestedGroups(doc, 'week', '2027-01-11', carried, groupIds())).toEqual([
      group('g1', 6, 'beef'),
    ])
    expect(doc.plans.last?.groups).toEqual([group('a', 7, 'beef')])
  })
})

describe('homePlan', () => {
  const lastWeek = plan('last', 'week', '2027-01-04')
  const thisWeek = plan('this', 'week', '2027-01-11')
  const nextWeek = plan('next', 'week', '2027-01-18')
  const weekAfter = plan('after', 'week', '2027-01-25')

  test('is the plan in use today', () => {
    const doc = docWith({ plans: [lastWeek, thisWeek, nextWeek] })
    expect(homePlan(doc, '2027-01-13')?.id).toBe('this')
  })

  test('with no plan in use, is the next plan to start', () => {
    const doc = docWith({ plans: [lastWeek, nextWeek, weekAfter] })
    expect(homePlan(doc, '2027-01-13')?.id).toBe('next')
  })

  test('with nothing in use or coming up, is the plan that ended last', () => {
    const doc = docWith({ plans: [lastWeek, thisWeek] })
    expect(homePlan(doc, '2027-02-20')?.id).toBe('this')
  })

  test('with overlapping plans that are all over, is the one that ended last', () => {
    const doc = docWith({ plans: [plan('month', 'month', '2027-01-01'), lastWeek] })
    expect(homePlan(doc, '2027-02-20')?.id).toBe('month')
  })

  test('is null when there are no plans, or only removed ones', () => {
    expect(homePlan(docWith({}), '2027-01-13')).toBeNull()
    const removed = docWith({ plans: [plan('gone', 'week', '2027-01-11', { deleted: true })] })
    expect(homePlan(removed, '2027-01-13')).toBeNull()
  })
})

describe('hasEnded', () => {
  test("is true only after the plan's last day", () => {
    const week = plan('p', 'week', '2027-01-04')
    expect(hasEnded(week, '2027-01-10')).toBe(false)
    expect(hasEnded(week, '2027-01-11')).toBe(true)
  })
})

describe('carrySource', () => {
  const lastWeek = plan('last', 'week', '2027-01-04')

  test('is the plan the new one follows on from, once that plan has started', () => {
    const doc = docWith({ plans: [lastWeek] })
    expect(carrySource(doc, '2027-01-11', '2027-01-04')?.id).toBe('last')
    expect(carrySource(doc, '2027-01-11', '2027-01-09')?.id).toBe('last')
    expect(carrySource(doc, '2027-01-11', '2027-01-12')?.id).toBe('last')
  })

  test('is null while the earlier plan has not started: nothing was "never cooked" yet', () => {
    const doc = docWith({ plans: [plan('soon', 'week', '2027-01-11')] })
    expect(carrySource(doc, '2027-01-18', '2027-01-09')).toBeNull()
  })

  test('is null when no plan comes before the new one', () => {
    expect(carrySource(docWith({}), '2027-01-11', '2027-01-09')).toBeNull()
    expect(carrySource(docWith({ plans: [lastWeek] }), '2027-01-01', '2027-01-09')).toBeNull()
  })
})

describe('removing a plan that has history', () => {
  const doc = docWith({
    plans: [
      plan('p', 'week', '2027-01-04'),
      plan('q', 'week', '2027-01-11'),
      plan('r', 'week', '2027-01-18'),
    ],
    dishes: [
      dish('d1', 'p', 'stew', { outcome: cooked }),
      dish('d2', 'q', 'stew'),
      dish('d3', 'r', 'stew', { outcome: leftoversOf('stew') }),
    ],
  })

  test('a plan with a cooked or swapped dish cannot be removed', () => {
    expect(canRemovePlan(doc, 'p')).toBe(false)
    expect(canRemovePlan(doc, 'r')).toBe(false)
    expect(removePlan('p')(doc, testCtx())).toBe(doc)
  })

  test('a plan whose dishes all still wait to be cooked can be removed', () => {
    expect(canRemovePlan(doc, 'q')).toBe(true)
    expect(removePlan('q')(doc, testCtx()).plans.q?.deleted).toBe(true)
  })
})

describe('removedPlans', () => {
  test('lists the removed plans, latest start first', () => {
    const doc = docWith({
      plans: [
        plan('a', 'week', '2027-01-04', { deleted: true }),
        plan('b', 'week', '2027-01-18', { deleted: true }),
        plan('c', 'week', '2027-01-11'),
      ],
    })
    expect(ids(removedPlans(doc))).toEqual(['b', 'a'])
  })
})

describe('findPlan', () => {
  const doc = docWith({
    plans: [plan('p', 'week', '2027-01-04'), plan('gone', 'week', '2027-01-11', { deleted: true })],
  })

  test('finds a plan by its id, deleted or not', () => {
    expect(findPlan(doc, 'p')?.id).toBe('p')
    expect(findPlan(doc, 'gone')?.deleted).toBe(true)
  })

  test('finds nothing for any other text, such as a word every object knows', () => {
    expect(findPlan(doc, 'nope')).toBeUndefined()
    expect(findPlan(doc, 'constructor')).toBeUndefined()
    expect(findPlan(doc, '__proto__')).toBeUndefined()
    expect(findPlan(doc, undefined)).toBeUndefined()
  })
})

describe('deleting a plan that carried dishes over', () => {
  const doc = docWith({
    recipes,
    plans: [plan('last', 'week', '2027-01-04')],
    dishes: [
      dish('waiting', 'last', 'stew', { groupId: 'g' }),
      dish('odd', 'last', 'roast', { groupId: 'g' }),
    ],
  })
  const carried = planNextWeek(['waiting', 'odd'], [], [group('g1', 5, 'beef')])(doc, testCtx())

  test('a carried dish remembers where it came from', () => {
    expect(carried.dishes.waiting).toMatchObject({
      planId: 'next',
      groupId: 'g1',
      carriedFrom: { planId: 'last', groupId: 'g' },
    })
  })

  test('deleting the new plan gives the carried dishes back, in and outside its groups', () => {
    const after = removePlan('next')(carried, testCtx())
    expect(after.plans.next?.deleted).toBe(true)
    expect(after.dishes.waiting).toMatchObject({ planId: 'last', groupId: 'g' })
    expect(after.dishes.odd).toMatchObject({ planId: 'last', groupId: 'g' })
    expect(after.dishes.waiting).not.toHaveProperty('carriedFrom')
    expect(parseDoc(after).ok).toBe(true)
  })
})

describe('canRestorePlan', () => {
  const removed = plan('gone', 'week', '2027-01-11', { deleted: true, groups: sixBeef })

  test('is true while the plan still holds the dish it carried outside its groups', () => {
    const doc = docWith({ plans: [removed], dishes: [dish('carried', 'gone', 'roast')] })
    expect(canRestorePlan(doc, removed)).toBe(true)
  })

  test('is false once that dish went back, or into another plan: the days no longer add up', () => {
    const doc = docWith({ plans: [removed], dishes: [dish('carried', 'last', 'roast')] })
    expect(canRestorePlan(doc, removed)).toBe(false)
  })
})

describe('leftToChoose', () => {
  const week = plan('p', 'week', '2027-01-04', {
    groups: [group('beef', 5, 'beef'), group('chicken', 2, 'chicken')],
  })
  const inGroup = (id: string, groupId: string) => dish(id, 'p', 'stew', { groupId })

  test('counts the free places in the groups', () => {
    const doc = docWith({ plans: [week], dishes: [inGroup('a', 'beef'), inGroup('b', 'chicken')] })
    expect(leftToChoose(doc, week, '2027-01-06')).toBe(5)
  })

  test('a group that holds too many after a sync does not hide the free places of another', () => {
    const tooMany = ['a', 'b', 'c'].map((id) => inGroup(id, 'chicken'))
    expect(leftToChoose(docWith({ plans: [week], dishes: tooMany }), week, '2027-01-06')).toBe(5)
  })

  test('is 0 once the plan has ended, whatever was moved out of it', () => {
    const doc = docWith({ plans: [week], dishes: [inGroup('a', 'beef')] })
    expect(leftToChoose(doc, week, '2027-01-10')).toBe(6)
    expect(leftToChoose(doc, week, '2027-01-11')).toBe(0)
  })
})

describe('groupLabel', () => {
  test('names one protein, or joins an either-or group with "or"', () => {
    const doc = docWith({})
    expect(groupLabel(doc, group('g', 1, 'chicken'))).toBe('Chicken')
    expect(groupLabel(doc, group('g', 5, 'chicken', 'tofu', 'fish'))).toBe(
      'Chicken or Tofu or Fish',
    )
  })

  test('still names a removed protein', () => {
    const doc = docWith({
      proteins: [{ id: 'beef', updatedAt: 9, deleted: true, name: 'Beef' }],
    })
    expect(groupLabel(doc, group('g', 1, 'beef'))).toBe('Beef')
  })
})

describe('nextPlan', () => {
  const first = plan('first', 'week', '2027-01-04')
  const second = plan('second', 'week', '2027-01-11')
  const third = plan('third', 'week', '2027-01-18')
  const doc = docWith({
    plans: [third, first, second, plan('removed', 'week', '2027-01-06', { deleted: true })],
  })

  test('is the plan that starts next after this one', () => {
    expect(nextPlan(doc, first)?.id).toBe('second')
    expect(nextPlan(doc, second)?.id).toBe('third')
  })

  test('is null when no later plan exists', () => {
    expect(nextPlan(doc, third)).toBeNull()
  })
})

describe('placesFor', () => {
  const now = plan('now', 'week', '2027-01-11', {
    groups: [group('now-any', 4, 'beef', 'chicken'), group('now-beef', 3, 'beef')],
  })
  const next = plan('next', 'week', '2027-01-18', { groups: [group('next-beef', 7, 'beef')] })
  const later = plan('later', 'week', '2027-01-25', { groups: [group('later-beef', 7, 'beef')] })
  const stew = recipe('stew', 'beef')
  const places = (doc: Doc, of: Recipe = stew) =>
    placesFor(doc, of, '2027-01-12').map(({ plan: { id }, group }) => [id, group.id])

  test('offers the plan in use and the next one to start, each with its group for the protein', () => {
    const doc = docWith({ recipes, plans: [later, next, now] })
    expect(places(doc)).toEqual([
      ['now', 'now-beef'],
      ['next', 'next-beef'],
    ])
  })

  test('takes a wider group when the group of that protein alone is full', () => {
    const full = [1, 2, 3].map((n) => dish(`d${n}`, 'now', 'burger', { groupId: 'now-beef' }))
    const doc = docWith({ recipes, plans: [now], dishes: full })
    expect(places(doc)).toEqual([['now', 'now-any']])
  })

  test('a plan with no free day for the protein is left out', () => {
    const doc = docWith({ recipes, plans: [now, next] })
    expect(places(doc, recipe('salmon', 'fish'))).toEqual([])
    const full = [1, 2, 3, 4, 5, 6, 7].map((n) =>
      dish(`d${n}`, 'next', 'burger', { groupId: 'next-beef' }),
    )
    expect(places(docWith({ recipes, plans: [now, next], dishes: full }))).toEqual([
      ['now', 'now-beef'],
    ])
  })

  test('with no plan in use, only the next one to start counts', () => {
    const doc = docWith({ recipes, plans: [next, later, plan('over', 'week', '2027-01-04')] })
    expect(places(doc)).toEqual([['next', 'next-beef']])
    expect(places(docWith({ recipes }))).toEqual([])
  })

  test('a removed recipe goes nowhere', () => {
    const doc = docWith({ recipes, plans: [now] })
    expect(places(doc, recipe('stew', 'beef', { deleted: true }))).toEqual([])
  })
})

describe('plansToAddTo', () => {
  const now = plan('now', 'week', '2027-01-11')
  const next = plan('next', 'week', '2027-01-18')
  const later = plan('later', 'week', '2027-01-25')
  const over = plan('over', 'week', '2027-01-04')

  test('is the plan in use today, then the next one to start', () => {
    const doc = docWith({ plans: [later, over, next, now] })
    expect(ids(plansToAddTo(doc, '2027-01-12'))).toEqual(['now', 'next'])
  })

  test('leaves out what is not there', () => {
    expect(ids(plansToAddTo(docWith({ plans: [over, later] }), '2027-01-12'))).toEqual(['later'])
    expect(ids(plansToAddTo(docWith({ plans: [now] }), '2027-01-12'))).toEqual(['now'])
    expect(plansToAddTo(docWith({ plans: [over] }), '2027-01-12')).toEqual([])
  })
})

describe('changing the groups of a plan', () => {
  const beef = group('beef', 4, 'beef')
  const chicken = group('chicken', 3, 'chicken')
  const week = plan('p', 'week', '2027-01-04', { groups: [beef, chicken] })
  const before = docWith({
    recipes,
    plans: [week],
    dishes: [
      dish('b1', 'p', 'stew', { groupId: 'beef' }),
      dish('b2', 'p', 'burger', { groupId: 'beef', outcome: cooked }),
      dish('removed', 'p', 'burger', { groupId: 'beef', deleted: true }),
    ],
  })
  const either = group('either', 2, 'tofu', 'fish')

  test('days move from one group to another', () => {
    const groups = [group('beef', 2, 'beef'), group('chicken', 5, 'chicken')]
    expect(canChangeGroups(before, week, groups)).toBe(true)
    const after = changePlanGroups('p', groups)(before, testCtx())
    expect(after.plans.p).toEqual({ ...week, groups, updatedAt: 99 })
    expect(parseDoc(after).ok).toBe(true)
  })

  test('an either-or group can be added, and a group left with no days goes', () => {
    const groups = [group('beef', 5, 'beef'), group('chicken', 0, 'chicken'), either]
    const after = changePlanGroups('p', groups)(before, testCtx())
    expect(after.plans.p?.groups).toEqual([group('beef', 5, 'beef'), either])
  })

  test('the days must still add up to the length of the plan', () => {
    const tooFew = [group('beef', 3, 'beef'), chicken]
    const tooMany = [beef, chicken, either]
    expect(canChangeGroups(before, week, tooFew)).toBe(false)
    expect(canChangeGroups(before, week, tooMany)).toBe(false)
    expect(changePlanGroups('p', tooFew)(before, testCtx())).toBe(before)
    expect(changePlanGroups('p', tooMany)(before, testCtx())).toBe(before)
  })

  test('a dish carried outside the groups keeps its day', () => {
    const doc = docWith({
      recipes,
      plans: [plan('p', 'week', '2027-01-04', { groups: [group('beef', 6, 'beef')] })],
      dishes: [dish('carried', 'p', 'salmon')],
    })
    const plan6 = doc.plans.p as Plan
    expect(canChangeGroups(doc, plan6, [group('beef', 4, 'beef'), either])).toBe(true)
    expect(canChangeGroups(doc, plan6, [group('beef', 5, 'beef'), either])).toBe(false)
  })

  test('a group cannot go below the dishes already in it, cooked or not', () => {
    const groups = [group('beef', 1, 'beef'), group('chicken', 6, 'chicken')]
    expect(canChangeGroups(before, week, groups)).toBe(false)
    expect(changePlanGroups('p', groups)(before, testCtx())).toBe(before)
    expect(canChangeGroups(before, week, [group('chicken', 7, 'chicken')])).toBe(false)
  })

  test('a group that holds dishes keeps its proteins', () => {
    const groups = [group('beef', 4, 'beef', 'pork'), chicken]
    expect(canChangeGroups(before, week, groups)).toBe(false)
    expect(canChangeGroups(before, week, [beef, group('chicken', 3, 'tofu')])).toBe(false)
  })

  test('two groups cannot share an id, and a group needs a protein', () => {
    const twins = [beef, group('chicken', 2, 'chicken'), group('chicken', 1, 'tofu')]
    expect(canChangeGroups(before, week, twins)).toBe(false)
    const noProtein = [beef, group('chicken', 2, 'chicken'), group('empty', 1)]
    expect(changePlanGroups('p', noProtein)(before, testCtx())).toBe(before)
  })

  test('a removed plan and a plan that does not exist are left alone', () => {
    const removed = removePlan('p')(docWith({ plans: [week] }), testCtx())
    expect(changePlanGroups('p', [group('beef', 7, 'beef')])(removed, testCtx())).toBe(removed)
    expect(changePlanGroups('nope', [beef, chicken])(before, testCtx())).toBe(before)
  })
})

describe('takeOffPlan and clearLeftDishes', () => {
  const week = plan('p', 'week', '2027-01-04', {
    groups: [group('beef', 5, 'beef'), group('any', 1, 'beef', 'chicken')],
  })
  const before = docWith({
    recipes,
    plans: [week],
    dishes: [
      dish('waiting', 'p', 'stew', { groupId: 'beef' }),
      dish('done', 'p', 'burger', { groupId: 'beef', outcome: cooked }),
      dish('carried', 'p', 'salmon'),
    ],
  })
  /** The days a plan accounts for: those of its groups and its dishes outside them. */
  const days = (doc: Doc) => {
    const { kind, startDate, groups } = doc.plans.p as Plan
    return daysLeft(kind, startDate, groups, carriedDishes(doc, 'p').length)
  }

  test('a dish taken off frees its place in the group', () => {
    const after = takeOffPlan('waiting')(before, testCtx())
    expect(after.dishes.waiting).toEqual({ ...before.dishes.waiting, deleted: true, updatedAt: 99 })
    expect(after.plans.p).toBe(before.plans.p)
    expect(leftToChoose(after, week, '2027-01-05')).toBe(
      leftToChoose(before, week, '2027-01-05') + 1,
    )
    expect(days(after)).toBe(0)
  })

  test('a dish outside the groups leaves its day to a new group for its protein', () => {
    const after = takeOffPlan('carried')(before, testCtx())
    expect(after.dishes.carried?.deleted).toBe(true)
    expect(after.plans.p).toEqual({
      ...week,
      groups: [...week.groups, group('new-1', 1, 'fish')],
      updatedAt: 99,
    })
    expect(days(after)).toBe(0)
    expect(parseDoc(after).ok).toBe(true)
  })

  test('or to the group that already takes its protein', () => {
    const doc = docWith({ recipes, plans: [week], dishes: [dish('carried', 'p', 'roast')] })
    const after = takeOffPlan('carried')(doc, testCtx())
    expect(after.plans.p?.groups).toEqual([
      group('beef', 5, 'beef'),
      group('any', 2, 'beef', 'chicken'),
    ])
  })

  test('only a dish that still waits can be taken off', () => {
    expect(takeOffPlan('done')(before, testCtx())).toBe(before)
    expect(takeOffPlan('nope')(before, testCtx())).toBe(before)
    const off = takeOffPlan('waiting')(before, testCtx())
    expect(takeOffPlan('waiting')(off, testCtx())).toBe(off)
  })

  test('clearLeftDishes takes off every dish that still waits and keeps what was eaten', () => {
    const after = clearLeftDishes('p')(before, testCtx())
    expect(ids(planDishes(after, 'p'))).toEqual(['done'])
    expect(uncookedDishes(after, 'p')).toEqual([])
    expect(days(after)).toBe(0)
    expect(clearLeftDishes('p')(after, testCtx())).toBe(after)
    expect(clearLeftDishes('nope')(before, testCtx())).toBe(before)
  })
})

describe('removePlanForGood', () => {
  const removed = plan('p', 'week', '2027-01-04', { deleted: true, groups: sevenBeef })
  const before = deepFreeze(
    putRow(
      docWith({
        plans: [removed, plan('kept', 'week', '2027-01-11')],
        dishes: [dish('d', 'p', 'stew', { groupId: 'g1' }), dish('other', 'kept', 'stew')],
      }),
      'groceryItems',
      { id: 'p|foil', updatedAt: 1, deleted: false, planId: 'p', name: 'Foil', ticked: false },
    ),
  )
  const after = removePlanForGood('p')(before, testCtx())

  test('leaves only a marker of the plan, and takes its dishes and own items with it', () => {
    expect(after.plans.p).toEqual({ ...removed, groups: [], gone: true, updatedAt: 99 })
    expect(after.dishes.d).toEqual({ ...before.dishes.d, deleted: true, updatedAt: 99 })
    expect(after.groceryItems['p|foil']?.deleted).toBe(true)
    expect(after.dishes.other).toBe(before.dishes.other)
    expect(parseDoc(after).ok).toBe(true)
  })

  test('the plan is no longer listed as removed and cannot come back', () => {
    expect(ids(removedPlans(before))).toEqual(['p'])
    expect(removedPlans(after)).toEqual([])
    expect(canRestorePlan(after, after.plans.p as Plan)).toBe(false)
    expect(restorePlan('p')(after, testCtx())).toBe(after)
    expect(removePlanForGood('p')(after, testCtx())).toBe(after)
  })

  test('only a removed plan can go for good', () => {
    expect(removePlanForGood('kept')(before, testCtx())).toBe(before)
    expect(removePlanForGood('nope')(before, testCtx())).toBe(before)
  })
})

describe('leftoversNote and cooking something else', () => {
  const week = plan('p', 'week', '2027-01-04', {
    groups: [group('chicken', 4, 'chicken'), group('any', 3, 'tofu', 'fish')],
  })
  const note = (...dishes: Dish[]) =>
    leftoversNote(docWith({ recipes, plans: [week], dishes }), 'p')

  test('a dish cooked in place of another counts like a leftovers swap', () => {
    const insteadOfRoast: Outcome = { kind: 'cooked', on: '2027-01-05', insteadOf: 'roast' }
    expect(note(dish('d', 'p', 'ribs', { groupId: 'chicken', outcome: insteadOfRoast }))).toEqual({
      extra: [{ proteinId: 'pork', count: 1 }],
      missed: [{ proteinId: 'chicken', count: 1 }],
    })
  })

  test('a dish cooked in a free place of a group for another protein is one more and one less', () => {
    expect(note(dish('d', 'p', 'ribs', { groupId: 'chicken', outcome: cooked }))).toEqual({
      extra: [{ proteinId: 'pork', count: 1 }],
      missed: [{ proteinId: 'chicken', count: 1 }],
    })
  })

  test('in an either-or group nobody can say which protein was missed', () => {
    expect(note(dish('d', 'p', 'ribs', { groupId: 'any', outcome: cooked }))).toEqual({
      extra: [{ proteinId: 'pork', count: 1 }],
      missed: [],
    })
  })

  test('a dish cooked as its group asks, or outside the groups, changes nothing', () => {
    expect(
      note(
        dish('fits', 'p', 'roast', { groupId: 'chicken', outcome: cooked }),
        dish('fits-either', 'p', 'salmon', { groupId: 'any', outcome: cooked }),
        dish('carried', 'p', 'ribs', { outcome: cooked }),
        dish('waiting', 'p', 'ribs', { groupId: 'chicken' }),
        dish('out', 'p', 'ribs', {
          groupId: 'chicken',
          outcome: { kind: 'ateOut', on: '2027-01-05', what: null },
        }),
      ),
    ).toEqual({ extra: [], missed: [] })
  })
})
