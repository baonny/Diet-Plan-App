import { describe, expect, test } from 'vitest'
import { emptyDoc } from '../../core/doc'
import type { Dish, Doc, Group, Outcome, Plan, Recipe } from '../../core/types'
import {
  cookedWords,
  countOf,
  hasLaterPlan,
  outcomeWords,
  planCallouts,
  planSubtitle,
  progressParts,
} from './planWords'

const TODAY = '2027-01-06'
const cooked: Outcome = { kind: 'cooked', on: '2027-01-05' }

function plan(id: string, startDate: string, more: Partial<Plan> = {}): Plan {
  return { id, updatedAt: 1, deleted: false, kind: 'week', startDate, groups: [], ...more }
}

function group(id: string, count: number, ...proteinIds: string[]): Group {
  return { id, proteinIds, count }
}

function recipe(id: string, name: string): Recipe {
  return {
    id,
    updatedAt: 1,
    deleted: false,
    name,
    mainProteinId: 'beef',
    otherProteinIds: [],
    ingredients: [],
    steps: [],
    link: null,
    photoId: null,
  }
}

/** `count` dishes of plan `planId`, the first `done` of them cooked. */
function dishes(
  planId: string,
  count: number,
  done: number,
  groupId: string | null = null,
): Dish[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${planId}-${groupId}-${index}`,
    updatedAt: 1,
    deleted: false,
    planId,
    recipeId: 'stew',
    groupId,
    outcome: index < done ? cooked : null,
  }))
}

function docWith(plans: Plan[], rows: Dish[] = []): Doc {
  return {
    ...emptyDoc(),
    recipes: { stew: recipe('stew', 'Beef stew') },
    plans: Object.fromEntries(plans.map((row) => [row.id, row])),
    dishes: Object.fromEntries(rows.map((row) => [row.id, row])),
  }
}

test('countOf picks the word for one or for many', () => {
  expect(countOf(1, 'dish', 'dishes')).toBe('1 dish')
  expect(countOf(2, 'dish', 'dishes')).toBe('2 dishes')
  expect(countOf(0, 'dish', 'dishes')).toBe('0 dishes')
})

describe('planSubtitle', () => {
  test('says when a running plan ends, from its first day to its last', () => {
    expect(planSubtitle(plan('a', '2027-01-04'), '2027-01-04')).toBe('Week plan · ends Sun 10 Jan')
    expect(planSubtitle(plan('a', '2027-01-04'), TODAY)).toBe('Week plan · ends Sun 10 Jan')
    expect(planSubtitle(plan('a', '2027-01-04'), '2027-01-10')).toBe('Week plan · ends Sun 10 Jan')
  })

  test('says when a plan starts while it has not begun', () => {
    expect(planSubtitle(plan('a', '2027-01-04'), '2027-01-03')).toBe('Week plan · starts Mon 4 Jan')
  })

  test('says when a plan ended once its last day is over', () => {
    expect(planSubtitle(plan('a', '2027-01-04'), '2027-01-11')).toBe('Week plan · ended Sun 10 Jan')
  })

  test('names a month plan', () => {
    expect(planSubtitle(plan('a', '2027-01-04', { kind: 'month' }), TODAY)).toBe(
      'Month plan · ends Wed 3 Feb',
    )
  })
})

describe('progressParts', () => {
  const progress = { days: 7, picked: 7, cooked: 2, leftovers: 0, ateOut: 0, toCook: 4 }

  test('counts leftovers and dinners out as done', () => {
    expect(progressParts({ ...progress, leftovers: 1, ateOut: 1, toCook: 3 }, 0)).toEqual([
      '4 of 7 done',
      '3 to cook',
    ])
  })

  test('adds what is still to choose', () => {
    expect(progressParts({ ...progress, picked: 5, toCook: 3 }, 2)).toEqual([
      '2 of 7 done',
      '3 to cook',
      '2 still to choose',
    ])
  })

  test('does not ask to choose for the dishes that moved on into the next plan', () => {
    expect(progressParts({ ...progress, picked: 5, cooked: 5, toCook: 0 }, 0)).toEqual([
      '5 of 7 done',
      '0 to cook',
    ])
  })
})

describe('cookedWords and outcomeWords', () => {
  const doc = docWith([])

  test('say "today" for today', () => {
    expect(cookedWords(TODAY, TODAY)).toBe('Cooked today')
    expect(outcomeWords(doc, { kind: 'cooked', on: TODAY }, TODAY)).toBe('Cooked today')
    expect(outcomeWords(doc, { kind: 'leftovers', on: TODAY, fromRecipeId: 'stew' }, TODAY)).toBe(
      'Had leftovers of Beef stew today',
    )
  })

  test('give the day for an earlier day', () => {
    expect(cookedWords('2027-01-05', TODAY)).toBe('Cooked Tue 5 Jan')
    expect(
      outcomeWords(doc, { kind: 'leftovers', on: '2027-01-05', fromRecipeId: 'stew' }, TODAY),
    ).toBe('Had leftovers of Beef stew on Tue 5 Jan')
  })

  test('name the dish that was planned when something else was cooked', () => {
    expect(outcomeWords(doc, { kind: 'cooked', on: TODAY, insteadOf: 'stew' }, TODAY)).toBe(
      'Cooked today instead of Beef stew',
    )
  })

  test('say what was eaten out, when that was written down', () => {
    expect(outcomeWords(doc, { kind: 'ateOut', on: TODAY, what: null }, TODAY)).toBe(
      'Ate out today',
    )
    expect(outcomeWords(doc, { kind: 'ateOut', on: '2027-01-05', what: 'Sushi' }, TODAY)).toBe(
      'Ate out on Tue 5 Jan: Sushi',
    )
  })

  test('still read well when the leftovers recipe is missing', () => {
    expect(outcomeWords(doc, { kind: 'leftovers', on: TODAY, fromRecipeId: 'gone' }, TODAY)).toBe(
      'Had leftovers of Unknown recipe today',
    )
  })
})

describe('hasLaterPlan', () => {
  test('is true only when a plan that was not removed starts later', () => {
    const first = plan('a', '2027-01-04')
    const second = plan('b', '2027-01-11')
    expect(hasLaterPlan(docWith([first, second]), first)).toBe(true)
    expect(hasLaterPlan(docWith([first, second]), second)).toBe(false)
    expect(hasLaterPlan(docWith([first, { ...second, deleted: true }]), first)).toBe(false)
  })
})

describe('planCallouts', () => {
  const beef = group('g', 7, 'beef')
  const running = plan('a', '2027-01-04', { groups: [beef] })

  test('is empty for a full plan that is being worked through', () => {
    expect(planCallouts(docWith([running], dishes('a', 7, 3, 'g')), running, TODAY)).toEqual([])
  })

  test('says how many dishes are still to choose', () => {
    const doc = docWith([running], dishes('a', 5, 0, 'g'))
    expect(planCallouts(doc, running, TODAY)).toEqual([
      {
        id: 'choose',
        tone: 'info',
        message: '2 dishes still to choose.',
        action: { label: 'Choose', to: '/plans/a/pick' },
      },
    ])
    expect(
      planCallouts(docWith([running], dishes('a', 6, 0, 'g')), running, TODAY)[0]?.message,
    ).toBe('1 dish still to choose.')
  })

  test('stops asking to choose once the plan has ended', () => {
    const doc = docWith([running, plan('b', '2027-01-11')], dishes('a', 5, 5, 'g'))
    expect(planCallouts(doc, running, '2027-01-11')).toEqual([])
  })

  test('warns about a group that holds more dishes than it has days', () => {
    const either = group('e', 1, 'chicken', 'tofu')
    const tight = plan('a', '2027-01-04', { groups: [group('g', 4, 'beef'), either] })
    const doc = docWith([tight], [...dishes('a', 4, 0, 'g'), ...dishes('a', 3, 0, 'e')])
    expect(planCallouts(doc, tight, TODAY)).toEqual([
      {
        id: 'too-many-e',
        tone: 'warning',
        message: 'Chicken or Tofu has 3 dishes but only 1 day.',
        action: { label: 'Fix it', to: '/plans/a/pick' },
      },
    ])
  })

  test('says what was not cooked once the plan has ended and nothing follows it', () => {
    const doc = docWith([running], dishes('a', 7, 4, 'g'))
    expect(planCallouts(doc, running, '2027-01-11')).toEqual([
      {
        id: 'ended',
        tone: 'info',
        message: "This plan ended on Sun 10 Jan. 3 dishes weren't cooked.",
        action: { label: 'Make the next plan', to: '/plans/new' },
      },
    ])
    expect(
      planCallouts(docWith([running], dishes('a', 7, 6, 'g')), running, '2027-01-11')[0]?.message,
    ).toBe("This plan ended on Sun 10 Jan. 1 dish wasn't cooked.")
  })

  test('stays quiet about an ended plan when a later plan exists', () => {
    const doc = docWith([running, plan('b', '2027-01-11')], dishes('a', 7, 4, 'g'))
    expect(planCallouts(doc, running, '2027-01-11')).toEqual([])
  })

  test('cheers when every dish is done, and points to the next plan', () => {
    const doc = docWith([running], dishes('a', 7, 7, 'g'))
    expect(planCallouts(doc, running, TODAY)).toEqual([
      {
        id: 'finished',
        tone: 'success',
        message: "That's the whole plan: 7 of 7 done.",
        action: { label: 'Plan the next one', to: '/plans/new' },
      },
    ])
  })

  test('counts a dish swapped for leftovers as done', () => {
    const [swapped, ...rest] = dishes('a', 7, 7, 'g')
    const leftovers: Outcome = { kind: 'leftovers', on: '2027-01-05', fromRecipeId: 'stew' }
    const doc = docWith([running], [{ ...swapped!, outcome: leftovers }, ...rest])
    expect(planCallouts(doc, running, TODAY)[0]?.message).toBe(
      "That's the whole plan: 7 of 7 done.",
    )
  })

  test('only cheers for a finished plan that has ended', () => {
    const doc = docWith([running], dishes('a', 7, 7, 'g'))
    expect(planCallouts(doc, running, '2027-01-11').map(({ id }) => id)).toEqual(['finished'])
  })

  test('does not point to the next plan when one already exists', () => {
    const doc = docWith([running, plan('b', '2027-01-11')], dishes('a', 7, 7, 'g'))
    expect(planCallouts(doc, running, TODAY)).toEqual([
      {
        id: 'finished',
        tone: 'success',
        message: "That's the whole plan: 7 of 7 done.",
        action: undefined,
      },
    ])
  })

  test('lists the callouts in a fixed order', () => {
    const tight = plan('a', '2027-01-04', {
      groups: [group('g', 1, 'beef'), group('h', 6, 'pork')],
    })
    const doc = docWith([tight], dishes('a', 2, 0, 'g'))
    expect(planCallouts(doc, tight, TODAY).map(({ id }) => id)).toEqual(['choose', 'too-many-g'])
    expect(planCallouts(doc, tight, '2027-01-11').map(({ id }) => id)).toEqual([
      'too-many-g',
      'ended',
    ])
  })
})
