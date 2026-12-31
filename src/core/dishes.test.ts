import { describe, expect, test } from 'vitest'
import {
  ateOut,
  byRecipeOrder,
  carriedDishes,
  clearOutcome,
  cookedDays,
  cookedInFreePlace,
  cookedInstead,
  freeGroups,
  freeSlots,
  groupChoices,
  groupDishes,
  isToCook,
  lastCooked,
  lastCookedHint,
  leftoverSources,
  markCooked,
  pickCount,
  pickDish,
  pickableRecipes,
  setOutcomeDay,
  surpriseAll,
  surpriseMe,
  swapChoices,
  swapDish,
  swapForLeftovers,
  unpickDish,
} from './dishes'
import { emptyDoc, planDishes, putRow } from './doc'
import { mergeDocs } from './merge'
import { undoOf } from './undo'
import type { Ctx, Dish, Doc, Group, Outcome, Plan, Recipe } from './types'

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

function recipe(
  id: string,
  name: string,
  mainProteinId: string,
  more: Partial<Recipe> = {},
): Recipe {
  return {
    id,
    updatedAt: 1,
    deleted: false,
    name,
    mainProteinId,
    otherProteinIds: [],
    ingredients: [],
    steps: [],
    link: null,
    photoId: null,
    ...more,
  }
}

function plan(id: string, groups: Group[], more: Partial<Plan> = {}): Plan {
  return {
    id,
    updatedAt: 1,
    deleted: false,
    kind: 'week',
    startDate: '2027-01-04',
    groups,
    ...more,
  }
}

/** A dish of the week plan's chicken group, unless told otherwise. */
function dish(id: string, recipeId: string, more: Partial<Dish> = {}): Dish {
  return {
    id,
    updatedAt: 1,
    deleted: false,
    planId: 'week',
    recipeId,
    groupId: 'g-chicken',
    outcome: null,
    ...more,
  }
}

function cookedOn(on: string): Outcome {
  return { kind: 'cooked', on }
}

function leftoversOf(fromRecipeId: string): Outcome {
  return { kind: 'leftovers', on: '2027-01-06', fromRecipeId }
}

/** Every doc the tests build is frozen, so any attempt to change one fails the test. */
function docWith(rows: { recipes?: Recipe[]; plans?: Plan[]; dishes?: Dish[] }): Doc {
  let doc = emptyDoc()
  for (const row of rows.recipes ?? []) doc = putRow(doc, 'recipes', row)
  for (const row of rows.plans ?? []) doc = putRow(doc, 'plans', row)
  for (const row of rows.dishes ?? []) doc = putRow(doc, 'dishes', row)
  return deepFreeze(doc)
}

function testCtx(idPrefix = 'new'): Ctx {
  let count = 0
  return { stamp: 99, today: '2027-01-06', newId: () => `${idPrefix}-${++count}` }
}

/** A repeatable stand-in for Math.random: the same seed always gives the same numbers. */
function seededRandom(seed: number): () => number {
  let state = seed
  const next = () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32
    return state / 2 ** 32
  }
  // Seeds that are close together start out with close numbers, so skip the first two.
  next()
  next()
  return next
}

const seeds = Array.from({ length: 25 }, (_, index) => index + 1)

function ids(rows: { id: string }[]): string[] {
  return rows.map((row) => row.id)
}

/** How many dishes of each recipe the plan holds. */
function recipeCounts(doc: Doc, planId: string): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const { recipeId } of planDishes(doc, planId)) counts[recipeId] = (counts[recipeId] ?? 0) + 1
  return counts
}

const chickenGroup: Group = { id: 'g-chicken', proteinIds: ['chicken'], count: 3 }
const eitherGroup: Group = { id: 'g-either', proteinIds: ['chicken', 'tofu'], count: 2 }
const beefGroup: Group = { id: 'g-beef', proteinIds: ['beef'], count: 2 }
const week = plan('week', [chickenGroup, eitherGroup, beefGroup])

const recipes = [
  recipe('roast', 'Roast chicken', 'chicken'),
  recipe('curry', 'Chicken curry', 'chicken'),
  recipe('soup', 'Chicken soup', 'chicken'),
  recipe('mapo', 'Mapo tofu', 'tofu'),
  recipe('stew', 'Beef stew', 'beef'),
]

/** The week plan and the five recipes, plus the given dishes. */
function weekWith(...dishes: Dish[]): Doc {
  return docWith({ recipes, plans: [week], dishes })
}

describe('isToCook', () => {
  test('a dish waits to be cooked until it is ticked off, swapped for leftovers or removed', () => {
    expect(isToCook(dish('a', 'roast'))).toBe(true)
    expect(isToCook(dish('a', 'roast', { outcome: cookedOn('2027-01-05') }))).toBe(false)
    expect(isToCook(dish('a', 'roast', { outcome: leftoversOf('stew') }))).toBe(false)
    expect(isToCook(dish('a', 'roast', { deleted: true }))).toBe(false)
  })
})

describe('groupDishes and carriedDishes', () => {
  const doc = weekWith(
    dish('in-chicken', 'roast'),
    dish('in-either', 'mapo', { groupId: 'g-either' }),
    dish('carried', 'stew', { groupId: null }),
    dish('removed', 'curry', { deleted: true }),
    dish('removed-carried', 'stew', { groupId: null, deleted: true }),
    dish('other-plan', 'roast', { planId: 'other' }),
    dish('other-plan-carried', 'roast', { planId: 'other', groupId: null }),
  )

  test('groupDishes lists the dishes of one group that are still in the plan', () => {
    expect(ids(groupDishes(doc, 'week', 'g-chicken'))).toEqual(['in-chicken'])
    expect(ids(groupDishes(doc, 'week', 'g-either'))).toEqual(['in-either'])
    expect(groupDishes(doc, 'week', 'g-beef')).toEqual([])
  })

  test('carriedDishes lists the dishes of the plan that belong to no group', () => {
    expect(ids(carriedDishes(doc, 'week'))).toEqual(['carried'])
  })
})

describe('freeSlots', () => {
  test('is the group count less the dishes the group holds, cooked or not', () => {
    const doc = weekWith(
      dish('a', 'roast'),
      dish('b', 'curry', { outcome: cookedOn('2027-01-05') }),
      dish('gone', 'soup', { deleted: true }),
    )
    expect(freeSlots(doc, 'week', chickenGroup)).toBe(1)
    expect(freeSlots(doc, 'week', beefGroup)).toBe(2)
  })

  test('two devices filling the same last slot leave the group over-full without a crash', () => {
    const lastSlot = weekWith(dish('a', 'roast'), dish('b', 'curry'))
    const onPhone = pickDish('week', 'g-chicken', 'soup')(lastSlot, testCtx('phone'))
    const onMac = pickDish('week', 'g-chicken', 'roast')(lastSlot, testCtx('mac'))
    const merged = deepFreeze(mergeDocs(onPhone, onMac))

    expect(freeSlots(merged, 'week', chickenGroup)).toBe(-1)
    expect(groupDishes(merged, 'week', 'g-chicken')).toHaveLength(4)
    expect(pickCount(merged, 'week', 'g-chicken', 'roast')).toBe(2)
    expect(pickDish('week', 'g-chicken', 'curry')(merged, testCtx())).toBe(merged)
    expect(surpriseMe('week', 'g-chicken', seededRandom(1))(merged, testCtx())).toBe(merged)

    const fixed = unpickDish('week', 'g-chicken', 'soup')(merged, testCtx())
    expect(freeSlots(fixed, 'week', chickenGroup)).toBe(0)
  })
})

describe('pickableRecipes', () => {
  test('lists the recipes whose main protein the group allows, by name', () => {
    const doc = weekWith()
    expect(ids(pickableRecipes(doc, chickenGroup))).toEqual(['curry', 'soup', 'roast'])
    expect(ids(pickableRecipes(doc, eitherGroup))).toEqual(['curry', 'soup', 'mapo', 'roast'])
    expect(pickableRecipes(doc, { id: 'g-fish', proteinIds: ['fish'], count: 1 })).toEqual([])
  })

  test('a supplemental protein does not make a recipe pickable', () => {
    const doc = docWith({
      recipes: [recipe('stir-fry', 'Beef stir fry', 'beef', { otherProteinIds: ['tofu'] })],
    })
    expect(pickableRecipes(doc, { id: 'g-tofu', proteinIds: ['tofu'], count: 1 })).toEqual([])
    expect(ids(pickableRecipes(doc, beefGroup))).toEqual(['stir-fry'])
  })

  test('leaves out removed recipes', () => {
    const doc = docWith({
      recipes: [
        recipe('roast', 'Roast chicken', 'chicken'),
        recipe('curry', 'Chicken curry', 'chicken', { deleted: true }),
      ],
    })
    expect(ids(pickableRecipes(doc, chickenGroup))).toEqual(['roast'])
  })
})

describe('pickDish', () => {
  test('adds a dish of the recipe to the group, still to cook', () => {
    const after = pickDish('week', 'g-chicken', 'roast')(weekWith(), testCtx())
    expect(groupDishes(after, 'week', 'g-chicken')).toEqual([
      {
        id: 'new-1',
        updatedAt: 99,
        deleted: false,
        planId: 'week',
        recipeId: 'roast',
        groupId: 'g-chicken',
        outcome: null,
      },
    ])
    expect(freeSlots(after, 'week', chickenGroup)).toBe(2)
  })

  test('the same recipe can be picked more than once', () => {
    const ctx = testCtx()
    const pick = pickDish('week', 'g-chicken', 'roast')
    const after = pick(pick(weekWith(), ctx), ctx)
    expect(pickCount(after, 'week', 'g-chicken', 'roast')).toBe(2)
    expect(ids(groupDishes(after, 'week', 'g-chicken'))).toEqual(['new-1', 'new-2'])
  })

  test('an either-or group takes a recipe of any of its proteins', () => {
    const ctx = testCtx()
    const withTofu = pickDish('week', 'g-either', 'mapo')(weekWith(), ctx)
    const withBoth = pickDish('week', 'g-either', 'curry')(withTofu, ctx)
    expect(freeSlots(withBoth, 'week', eitherGroup)).toBe(0)
  })

  test('refuses a full group', () => {
    const full = weekWith(
      dish('a', 'roast'),
      dish('b', 'curry', { outcome: cookedOn('2027-01-05') }),
      dish('c', 'soup', { outcome: leftoversOf('stew') }),
    )
    expect(pickDish('week', 'g-chicken', 'roast')(full, testCtx())).toBe(full)
  })

  test('refuses a recipe whose main protein the group does not allow', () => {
    const doc = weekWith()
    expect(pickDish('week', 'g-chicken', 'stew')(doc, testCtx())).toBe(doc)
    expect(pickDish('week', 'g-either', 'stew')(doc, testCtx())).toBe(doc)
  })

  test('refuses a removed recipe and a recipe that does not exist', () => {
    const doc = docWith({
      recipes: [recipe('roast', 'Roast chicken', 'chicken', { deleted: true })],
      plans: [week],
    })
    expect(pickDish('week', 'g-chicken', 'roast')(doc, testCtx())).toBe(doc)
    expect(pickDish('week', 'g-chicken', 'nope')(doc, testCtx())).toBe(doc)
  })

  test('refuses a plan or a group that does not exist', () => {
    const doc = weekWith()
    expect(pickDish('nope', 'g-chicken', 'roast')(doc, testCtx())).toBe(doc)
    expect(pickDish('week', 'nope', 'roast')(doc, testCtx())).toBe(doc)
  })
})

describe('pickCount', () => {
  test('counts the dishes of the recipe in that group only', () => {
    const doc = weekWith(
      dish('a', 'roast'),
      dish('b', 'roast', { outcome: cookedOn('2027-01-05') }),
      dish('c', 'roast', { deleted: true }),
      dish('d', 'roast', { groupId: 'g-either' }),
      dish('e', 'curry'),
    )
    expect(pickCount(doc, 'week', 'g-chicken', 'roast')).toBe(2)
    expect(pickCount(doc, 'week', 'g-either', 'roast')).toBe(1)
    expect(pickCount(doc, 'week', 'g-chicken', 'soup')).toBe(0)
  })
})

describe('unpickDish', () => {
  test('takes one dish of the recipe out of the group', () => {
    const before = weekWith(dish('a', 'roast'), dish('b', 'roast'), dish('c', 'curry'))
    const after = unpickDish('week', 'g-chicken', 'roast')(before, testCtx())
    expect(pickCount(after, 'week', 'g-chicken', 'roast')).toBe(1)
    expect(pickCount(after, 'week', 'g-chicken', 'curry')).toBe(1)
    expect(freeSlots(after, 'week', chickenGroup)).toBe(1)
  })

  test('removes the dish that was changed last and keeps its row', () => {
    const before = weekWith(
      dish('older', 'roast', { updatedAt: 4 }),
      dish('newest', 'roast', { updatedAt: 9 }),
      dish('middle', 'roast', { updatedAt: 6 }),
    )
    const after = unpickDish('week', 'g-chicken', 'roast')(before, testCtx())
    expect(after.dishes.newest).toEqual({ ...before.dishes.newest, deleted: true, updatedAt: 99 })
    expect(ids(groupDishes(after, 'week', 'g-chicken'))).toEqual(['older', 'middle'])
  })

  test('never touches a dish that was cooked or swapped for leftovers', () => {
    const done = weekWith(
      dish('cooked', 'roast', { outcome: cookedOn('2027-01-05'), updatedAt: 9 }),
      dish('swapped', 'roast', { outcome: leftoversOf('stew'), updatedAt: 8 }),
    )
    expect(unpickDish('week', 'g-chicken', 'roast')(done, testCtx())).toBe(done)

    const oneWaiting = weekWith(
      dish('cooked', 'roast', { outcome: cookedOn('2027-01-05'), updatedAt: 9 }),
      dish('waiting', 'roast', { updatedAt: 2 }),
    )
    const after = unpickDish('week', 'g-chicken', 'roast')(oneWaiting, testCtx())
    expect(ids(groupDishes(after, 'week', 'g-chicken'))).toEqual(['cooked'])
  })

  test('does nothing when the group does not hold the recipe', () => {
    const doc = weekWith(
      dish('other-recipe', 'curry'),
      dish('other-group', 'roast', { groupId: 'g-either' }),
      dish('carried', 'roast', { groupId: null }),
      dish('already-gone', 'roast', { deleted: true }),
    )
    expect(unpickDish('week', 'g-chicken', 'roast')(doc, testCtx())).toBe(doc)
  })
})

describe('surpriseMe', () => {
  const manyGroup: Group = { id: 'g-many', proteinIds: ['chicken'], count: 7 }
  const oneGroup: Group = { id: 'g-one', proteinIds: ['chicken'], count: 1 }
  const fishGroup: Group = { id: 'g-fish', proteinIds: ['fish'], count: 2 }
  const feast = plan('feast', [manyGroup, oneGroup, fishGroup, eitherGroup])

  function feastWith(...dishes: Dish[]): Doc {
    return docWith({ recipes, plans: [feast], dishes })
  }

  test('fills exactly the free slots, with recipes the group allows', () => {
    const before = weekWith(dish('picked', 'roast', { groupId: 'g-either' }))
    for (const seed of seeds) {
      const after = surpriseMe('week', 'g-either', seededRandom(seed))(before, testCtx())
      const added = groupDishes(after, 'week', 'g-either').filter(({ id }) => id !== 'picked')
      expect(added).toHaveLength(1)
      expect(added[0]).toEqual({
        id: 'new-1',
        updatedAt: 99,
        deleted: false,
        planId: 'week',
        recipeId: expect.stringMatching(/^(curry|soup|mapo)$/),
        groupId: 'g-either',
        outcome: null,
      })
      expect(freeSlots(after, 'week', eitherGroup)).toBe(0)
      expect(groupDishes(after, 'week', 'g-chicken')).toEqual([])
    }
  })

  test('avoids recipes already anywhere in the plan while others are available', () => {
    const before = feastWith(
      dish('carried', 'roast', { planId: 'feast', groupId: null }),
      dish('cooked', 'curry', {
        planId: 'feast',
        groupId: 'g-either',
        outcome: cookedOn('2027-01-05'),
      }),
    )
    for (const seed of seeds) {
      const after = surpriseMe('feast', 'g-one', seededRandom(seed))(before, testCtx())
      expect(recipeCounts(after, 'feast')).toEqual({ roast: 1, curry: 1, soup: 1 })
      expect(pickCount(after, 'feast', 'g-one', 'soup')).toBe(1)
    }
  })

  test('picks every recipe once before it picks any recipe twice', () => {
    for (const seed of seeds) {
      const after = surpriseMe('week', 'g-chicken', seededRandom(seed))(weekWith(), testCtx())
      expect(recipeCounts(after, 'week')).toEqual({ curry: 1, soup: 1, roast: 1 })
    }
  })

  test('when the recipes run out it repeats them evenly', () => {
    for (const seed of seeds) {
      const after = surpriseMe('feast', 'g-many', seededRandom(seed))(feastWith(), testCtx())
      const counts = Object.values(recipeCounts(after, 'feast'))
      expect(counts.toSorted((a, b) => a - b)).toEqual([2, 2, 3])
    }
  })

  test('a recipe already in the plan waits until the others have caught up', () => {
    const before = feastWith(
      dish('a', 'roast', { planId: 'feast', groupId: 'g-either' }),
      dish('b', 'roast', { planId: 'feast', groupId: 'g-either' }),
      dish('c', 'soup', { planId: 'feast', groupId: 'g-many' }),
      dish('d', 'curry', { planId: 'feast', groupId: 'g-many' }),
      dish('e', 'curry', { planId: 'feast', groupId: 'g-many', deleted: true }),
    )
    for (const seed of seeds) {
      const after = surpriseMe('feast', 'g-many', seededRandom(seed))(before, testCtx())
      expect(freeSlots(after, 'feast', manyGroup)).toBe(0)
      expect(recipeCounts(after, 'feast')).toEqual({ roast: 3, soup: 3, curry: 3 })
    }
  })

  test('the random number decides which recipe is picked', () => {
    const first = surpriseMe('feast', 'g-one', () => 0)(feastWith(), testCtx())
    const last = surpriseMe('feast', 'g-one', () => 0.999)(feastWith(), testCtx())
    expect(recipeCounts(first, 'feast')).toEqual({ curry: 1 })
    expect(recipeCounts(last, 'feast')).toEqual({ roast: 1 })
  })

  test('the same random numbers give the same picks', () => {
    const run = () => surpriseMe('feast', 'g-many', seededRandom(7))(feastWith(), testCtx())
    expect(run()).toEqual(run())
  })

  test('does nothing without a recipe for the group', () => {
    const doc = feastWith()
    expect(surpriseMe('feast', 'g-fish', seededRandom(1))(doc, testCtx())).toBe(doc)
  })

  test('does nothing without a free slot, or for a plan or group that does not exist', () => {
    const full = feastWith(dish('a', 'roast', { planId: 'feast', groupId: 'g-one' }))
    expect(surpriseMe('feast', 'g-one', seededRandom(1))(full, testCtx())).toBe(full)
    expect(surpriseMe('feast', 'nope', seededRandom(1))(full, testCtx())).toBe(full)
    expect(surpriseMe('nope', 'g-one', seededRandom(1))(full, testCtx())).toBe(full)
  })
})

describe('markCooked, swapForLeftovers and clearOutcome', () => {
  const before = weekWith(dish('tonight', 'roast'), dish('tomorrow', 'curry'))

  test('markCooked ticks the dish off with the day it was cooked', () => {
    const after = markCooked('tonight')(before, testCtx())
    expect(after.dishes.tonight).toEqual({
      ...before.dishes.tonight,
      outcome: { kind: 'cooked', on: '2027-01-06' },
      updatedAt: 99,
    })
    expect(after.dishes.tomorrow).toBe(before.dishes.tomorrow)
  })

  test('swapForLeftovers drops the dish and remembers what was eaten instead', () => {
    const after = swapForLeftovers('tonight', 'stew')(before, testCtx())
    expect(after.dishes.tonight).toEqual({
      ...before.dishes.tonight,
      outcome: { kind: 'leftovers', on: '2027-01-06', fromRecipeId: 'stew' },
      updatedAt: 99,
    })
    expect(planDishes(after, 'week').filter(isToCook)).toEqual([before.dishes.tomorrow])
  })

  test('a dish that already has an outcome keeps it', () => {
    const cooked = markCooked('tonight')(before, testCtx())
    expect(markCooked('tonight')(cooked, testCtx())).toBe(cooked)
    expect(swapForLeftovers('tonight', 'stew')(cooked, testCtx())).toBe(cooked)

    const swapped = swapForLeftovers('tonight', 'stew')(before, testCtx())
    expect(markCooked('tonight')(swapped, testCtx())).toBe(swapped)
    expect(swapForLeftovers('tonight', 'mapo')(swapped, testCtx())).toBe(swapped)
  })

  test('clearOutcome undoes either one', () => {
    const waiting = { ...before.dishes.tonight, updatedAt: 120 }
    const undo = { ...testCtx(), stamp: 120 }

    const cooked = markCooked('tonight')(before, testCtx())
    expect(clearOutcome('tonight')(cooked, undo).dishes.tonight).toEqual(waiting)

    const swapped = swapForLeftovers('tonight', 'stew')(before, testCtx())
    expect(clearOutcome('tonight')(swapped, undo).dishes.tonight).toEqual(waiting)
  })

  test('clearOutcome leaves a dish alone that is still to cook', () => {
    expect(clearOutcome('tonight')(before, testCtx())).toBe(before)
  })

  test('a removed dish and a dish that does not exist are left alone', () => {
    const doc = weekWith(
      dish('removed', 'roast', { deleted: true }),
      dish('removed-cooked', 'roast', { deleted: true, outcome: cookedOn('2027-01-05') }),
    )
    expect(markCooked('removed')(doc, testCtx())).toBe(doc)
    expect(swapForLeftovers('removed', 'stew')(doc, testCtx())).toBe(doc)
    expect(clearOutcome('removed-cooked')(doc, testCtx())).toBe(doc)
    expect(markCooked('nope')(doc, testCtx())).toBe(doc)
    expect(swapForLeftovers('nope', 'stew')(doc, testCtx())).toBe(doc)
    expect(clearOutcome('nope')(doc, testCtx())).toBe(doc)
  })

  test('leftovers must come from a recipe that exists; a removed one is fine', () => {
    const doc = docWith({
      recipes: [...recipes, recipe('pie', 'Fish pie', 'fish', { deleted: true })],
      plans: [week],
      dishes: [dish('tonight', 'roast')],
    })
    expect(swapForLeftovers('tonight', 'nope')(doc, testCtx())).toBe(doc)
    const after = swapForLeftovers('tonight', 'pie')(doc, testCtx())
    expect(after.dishes.tonight?.outcome).toEqual(leftoversOf('pie'))
  })
})

describe('leftoverSources', () => {
  test('lists each cooked recipe once, most recently cooked first', () => {
    const doc = weekWith(
      dish('a', 'roast', { outcome: cookedOn('2027-01-04') }),
      dish('b', 'stew', { outcome: cookedOn('2027-01-06') }),
      dish('c', 'roast', { outcome: cookedOn('2027-01-07') }),
      dish('d', 'mapo', { outcome: cookedOn('2027-01-05') }),
      dish('e', 'curry'),
    )
    expect(ids(leftoverSources(doc))).toEqual(['roast', 'stew', 'mapo'])
  })

  test('recipes cooked on the same day come in name order', () => {
    const doc = weekWith(
      dish('a', 'roast', { outcome: cookedOn('2027-01-05') }),
      dish('b', 'curry', { outcome: cookedOn('2027-01-05') }),
      dish('c', 'stew', { outcome: cookedOn('2027-01-05') }),
    )
    expect(ids(leftoverSources(doc))).toEqual(['stew', 'curry', 'roast'])
  })

  test('offers at most 12 recipes', () => {
    const days = Array.from({ length: 15 }, (_, index) => String(index + 1).padStart(2, '0'))
    const doc = docWith({
      recipes: days.map((day) => recipe(`recipe-${day}`, `Recipe ${day}`, 'chicken')),
      plans: [week],
      dishes: days.map((day) =>
        dish(`dish-${day}`, `recipe-${day}`, { outcome: cookedOn(`2027-01-${day}`) }),
      ),
    })
    const latestTwelve = days.toReversed().slice(0, 12)
    expect(ids(leftoverSources(doc))).toEqual(latestTwelve.map((day) => `recipe-${day}`))
  })

  test('ignores leftovers swaps, removed dishes, removed plans and unknown recipes', () => {
    const doc = docWith({
      recipes,
      plans: [week, plan('removed-plan', [], { deleted: true })],
      dishes: [
        dish('swapped', 'roast', { outcome: leftoversOf('curry') }),
        dish('removed', 'soup', { outcome: cookedOn('2027-01-05'), deleted: true }),
        dish('in-removed-plan', 'mapo', {
          planId: 'removed-plan',
          outcome: cookedOn('2027-01-05'),
        }),
        dish('in-no-plan', 'stew', { planId: 'nope', outcome: cookedOn('2027-01-05') }),
        dish('unknown-recipe', 'nope', { outcome: cookedOn('2027-01-05') }),
      ],
    })
    expect(leftoverSources(doc)).toEqual([])
  })

  test('still offers a recipe that was removed after it was cooked', () => {
    const doc = docWith({
      recipes: [recipe('roast', 'Roast chicken', 'chicken', { deleted: true })],
      plans: [week],
      dishes: [dish('a', 'roast', { outcome: cookedOn('2027-01-05') })],
    })
    expect(ids(leftoverSources(doc))).toEqual(['roast'])
  })
})

describe('lastCooked', () => {
  test('is the latest day the recipe was cooked, in any plan', () => {
    const doc = docWith({
      recipes,
      plans: [week, plan('next', [], { startDate: '2027-01-11' })],
      dishes: [
        dish('a', 'roast', { outcome: cookedOn('2027-01-05') }),
        dish('b', 'roast', { planId: 'next', groupId: null, outcome: cookedOn('2027-01-12') }),
        dish('c', 'roast', { outcome: cookedOn('2026-12-30') }),
        dish('d', 'curry', { outcome: cookedOn('2027-01-07') }),
      ],
    })
    expect(lastCooked(doc, 'roast')).toBe('2027-01-12')
    expect(lastCooked(doc, 'curry')).toBe('2027-01-07')
  })

  test('is null for a recipe that was never cooked', () => {
    const doc = weekWith(dish('waiting', 'roast'))
    expect(lastCooked(doc, 'roast')).toBeNull()
    expect(lastCooked(doc, 'nope')).toBeNull()
  })

  test('ignores leftovers, removed dishes and removed plans', () => {
    const doc = docWith({
      recipes,
      plans: [week, plan('removed-plan', [], { deleted: true })],
      dishes: [
        dish('cooked', 'roast', { outcome: cookedOn('2027-01-04') }),
        dish('dropped', 'roast', { outcome: leftoversOf('stew') }),
        dish('ate-leftovers', 'stew', { outcome: leftoversOf('roast') }),
        dish('removed', 'roast', { outcome: cookedOn('2027-01-08'), deleted: true }),
        dish('in-removed-plan', 'roast', {
          planId: 'removed-plan',
          outcome: cookedOn('2027-01-09'),
        }),
      ],
    })
    expect(lastCooked(doc, 'roast')).toBe('2027-01-04')
    expect(lastCooked(doc, 'stew')).toBeNull()
  })
})

describe('what a function is given', () => {
  test('every command returns a new doc and leaves the one it was given alone', () => {
    const before = weekWith(
      dish('waiting', 'roast'),
      dish('cooked', 'curry', { outcome: cookedOn('2027-01-05') }),
    )
    const untouched = structuredClone(before)
    const commands = [
      pickDish('week', 'g-chicken', 'soup'),
      unpickDish('week', 'g-chicken', 'roast'),
      surpriseMe('week', 'g-either', seededRandom(3)),
      markCooked('waiting'),
      swapForLeftovers('waiting', 'curry'),
      clearOutcome('cooked'),
    ]
    for (const command of commands) {
      expect(command(before, testCtx())).not.toBe(before)
    }
    expect(before).toEqual(untouched)
  })
})

describe('groupChoices', () => {
  test('lists the recipes that fit, A to Z, with how often each is picked', () => {
    const doc = weekWith(
      dish('d1', 'roast'),
      dish('d2', 'roast', { outcome: cookedOn('2027-01-05') }),
    )
    expect(
      groupChoices(doc, 'week', chickenGroup).map(({ recipe, picked, done, canAdd }) => ({
        id: recipe.id,
        picked,
        done,
        canAdd,
      })),
    ).toEqual([
      { id: 'curry', picked: 0, done: 0, canAdd: true },
      { id: 'soup', picked: 0, done: 0, canAdd: true },
      { id: 'roast', picked: 2, done: 1, canAdd: true },
    ])
  })

  test('keeps a picked recipe that no longer fits, so it can still be taken off', () => {
    const removedRoast = recipe('roast', 'Roast chicken', 'chicken', { deleted: true })
    const curryNowTofu = recipe('curry', 'Chicken curry', 'tofu')
    const doc = docWith({
      recipes: [removedRoast, curryNowTofu, recipe('soup', 'Chicken soup', 'chicken')],
      plans: [week],
      dishes: [dish('d1', 'roast'), dish('d2', 'curry')],
    })
    expect(
      groupChoices(doc, 'week', chickenGroup).map(({ recipe, picked, canAdd }) => ({
        id: recipe.id,
        picked,
        canAdd,
      })),
    ).toEqual([
      { id: 'curry', picked: 1, canAdd: false },
      { id: 'soup', picked: 0, canAdd: true },
      { id: 'roast', picked: 1, canAdd: false },
    ])
  })
})

describe('lastCookedHint', () => {
  test('says when the recipe was last cooked, in everyday words', () => {
    const doc = weekWith(
      dish('d1', 'roast', { outcome: cookedOn('2027-01-06') }),
      dish('d2', 'curry', { outcome: cookedOn('2026-12-16') }),
    )
    expect(lastCookedHint(doc, 'roast', '2027-01-06')).toBe('Cooked today')
    expect(lastCookedHint(doc, 'roast', '2027-01-07')).toBe('Last cooked yesterday')
    expect(lastCookedHint(doc, 'curry', '2027-01-06')).toBe('Last cooked 3 weeks ago')
    expect(lastCookedHint(doc, 'soup', '2027-01-06')).toBe('Not cooked yet')
  })
})

describe('surpriseMe and the cooking history', () => {
  const oneGroup: Group = { id: 'g-one', proteinIds: ['chicken'], count: 1 }
  const threeGroup: Group = { id: 'g-three', proteinIds: ['chicken'], count: 3 }
  const next = plan('next', [oneGroup, threeGroup], { startDate: '2027-01-11' })

  /** Roast was cooked this week, curry a month ago, soup never. */
  function nextWith(...dishes: Dish[]): Doc {
    return docWith({
      recipes,
      plans: [week, next],
      dishes: [
        dish('roast-cooked', 'roast', { outcome: cookedOn('2027-01-05') }),
        dish('curry-cooked', 'curry', { outcome: cookedOn('2026-12-05') }),
        ...dishes,
      ],
    })
  }

  test('favours the recipes not cooked for the longest, never cooked first', () => {
    const picked = new Set<string>()
    for (const seed of seeds) {
      const after = surpriseMe('next', 'g-one', seededRandom(seed))(nextWith(), testCtx())
      for (const recipeId of Object.keys(recipeCounts(after, 'next'))) picked.add(recipeId)
    }
    expect([...picked].toSorted()).toEqual(['curry', 'soup'])
  })

  test('still gets to every recipe before it repeats one', () => {
    for (const seed of seeds) {
      const after = surpriseMe('next', 'g-three', seededRandom(seed))(nextWith(), testCtx())
      expect(recipeCounts(after, 'next')).toEqual({ roast: 1, curry: 1, soup: 1 })
    }
  })

  test('recipes last cooked on the same day have the same chance', () => {
    const sameDay = docWith({
      recipes,
      plans: [week, next],
      dishes: [
        dish('a', 'roast', { outcome: cookedOn('2027-01-05') }),
        dish('b', 'curry', { outcome: cookedOn('2027-01-05') }),
        dish('c', 'soup', { outcome: cookedOn('2027-01-05') }),
      ],
    })
    const picked = new Set<string>()
    for (const seed of seeds) {
      const after = surpriseMe('next', 'g-one', seededRandom(seed))(sameDay, testCtx())
      for (const recipeId of Object.keys(recipeCounts(after, 'next'))) picked.add(recipeId)
    }
    expect([...picked].toSorted()).toEqual(['curry', 'roast', 'soup'])
  })
})

describe('surpriseAll', () => {
  test('fills the free places of every group, each with recipes it allows', () => {
    const before = weekWith(dish('picked', 'roast'))
    for (const seed of seeds) {
      const after = surpriseAll('week', seededRandom(seed))(before, testCtx())
      expect(freeGroups(after, 'week')).toEqual([])
      expect(planDishes(after, 'week')).toHaveLength(7)
      expect(recipeCounts(after, 'week').stew).toBe(2)
      for (const { recipeId } of groupDishes(after, 'week', 'g-chicken')) {
        expect(['roast', 'curry', 'soup']).toContain(recipeId)
      }
    }
  })

  test('is one change, so one Undo takes all of it back', () => {
    const before = weekWith(dish('picked', 'roast'))
    const after = surpriseAll('week', seededRandom(1))(before, testCtx())
    const undone = undoOf(before, after)(after, { ...testCtx(), stamp: 120 })
    expect(ids(planDishes(undone, 'week'))).toEqual(['picked'])
  })

  test('a full plan and a plan that does not exist are left alone', () => {
    const full = surpriseAll('week', seededRandom(1))(weekWith(), testCtx())
    expect(surpriseAll('week', seededRandom(2))(full, testCtx())).toBe(full)
    expect(surpriseAll('nope', seededRandom(2))(full, testCtx())).toBe(full)
  })
})

describe('ateOut', () => {
  const before = weekWith(
    dish('tonight', 'roast'),
    dish('done', 'curry', { outcome: leftoversOf('stew') }),
  )

  test('drops the dish for a meal out today and remembers what was eaten', () => {
    const after = ateOut('tonight', '  Sushi with friends ')(before, testCtx())
    expect(after.dishes.tonight).toEqual({
      ...before.dishes.tonight,
      outcome: { kind: 'ateOut', on: '2027-01-06', what: 'Sushi with friends' },
      updatedAt: 99,
    })
    expect(isToCook(after.dishes.tonight as Dish)).toBe(false)
  })

  test('what was eaten can be left empty, for a skipped night say', () => {
    const after = ateOut('tonight', '  ')(before, testCtx())
    expect(after.dishes.tonight?.outcome).toEqual({ kind: 'ateOut', on: '2027-01-06', what: null })
  })

  test('only a dish that still waits can be dropped', () => {
    expect(ateOut('done', 'Pizza')(before, testCtx())).toBe(before)
    expect(ateOut('nope', 'Pizza')(before, testCtx())).toBe(before)
  })

  test('clearOutcome puts the dish back on the list', () => {
    const after = ateOut('tonight', 'Pizza')(before, testCtx())
    const back = clearOutcome('tonight')(after, { ...testCtx(), stamp: 120 })
    expect(back.dishes.tonight).toEqual({ ...before.dishes.tonight, updatedAt: 120 })
  })
})

describe('cookedInstead', () => {
  const before = weekWith(
    dish('tonight', 'roast'),
    dish('done', 'curry', { outcome: cookedOn('2027-01-05') }),
  )

  test('the recipe is cooked today in the place of the dish, which remembers what was planned', () => {
    const after = cookedInstead('tonight', 'stew')(before, testCtx())
    expect(after.dishes.tonight).toEqual({
      ...before.dishes.tonight,
      recipeId: 'stew',
      outcome: { kind: 'cooked', on: '2027-01-06', insteadOf: 'roast' },
      updatedAt: 99,
    })
    expect(freeSlots(after, 'week', chickenGroup)).toBe(freeSlots(before, 'week', chickenGroup))
    expect(lastCooked(after, 'stew')).toBe('2027-01-06')
    expect(lastCooked(after, 'roast')).toBeNull()
  })

  test('cooking the planned recipe itself is plain cooking', () => {
    const after = cookedInstead('tonight', 'roast')(before, testCtx())
    expect(after.dishes.tonight?.outcome).toEqual({ kind: 'cooked', on: '2027-01-06' })
  })

  test('clearOutcome brings the planned dish back', () => {
    const after = cookedInstead('tonight', 'stew')(before, testCtx())
    const back = clearOutcome('tonight')(after, { ...testCtx(), stamp: 120 })
    expect(back.dishes.tonight).toEqual({ ...before.dishes.tonight, updatedAt: 120 })
  })

  test('needs a dish that still waits and a recipe in use', () => {
    const doc = docWith({
      recipes: [...recipes, recipe('pie', 'Fish pie', 'fish', { deleted: true })],
      plans: [week],
      dishes: [
        dish('tonight', 'roast'),
        dish('done', 'curry', { outcome: cookedOn('2027-01-05') }),
      ],
    })
    expect(cookedInstead('done', 'stew')(doc, testCtx())).toBe(doc)
    expect(cookedInstead('nope', 'stew')(doc, testCtx())).toBe(doc)
    expect(cookedInstead('tonight', 'pie')(doc, testCtx())).toBe(doc)
    expect(cookedInstead('tonight', 'nope')(doc, testCtx())).toBe(doc)
  })
})

describe('freeGroups and cookedInFreePlace', () => {
  const before = weekWith(
    dish('a', 'stew', { groupId: 'g-beef' }),
    dish('b', 'stew', { groupId: 'g-beef' }),
  )

  test('freeGroups lists the groups that can take one more dish', () => {
    expect(freeGroups(before, 'week')).toEqual([chickenGroup, eitherGroup])
    expect(freeGroups(before, 'nope')).toEqual([])
  })

  test('the recipe takes a free place of the group as cooked today, whatever its protein', () => {
    const after = cookedInFreePlace('week', 'g-chicken', 'stew')(before, testCtx())
    expect(after.dishes['new-1']).toEqual({
      id: 'new-1',
      updatedAt: 99,
      deleted: false,
      planId: 'week',
      recipeId: 'stew',
      groupId: 'g-chicken',
      outcome: { kind: 'cooked', on: '2027-01-06' },
    })
    expect(freeSlots(after, 'week', chickenGroup)).toBe(2)
  })

  test('nothing happens without a free place, a group or a recipe in use', () => {
    const removed = docWith({
      recipes: [...recipes, recipe('pie', 'Fish pie', 'fish', { deleted: true })],
      plans: [week],
    })
    expect(cookedInFreePlace('week', 'g-beef', 'roast')(before, testCtx())).toBe(before)
    expect(cookedInFreePlace('week', 'nope', 'roast')(before, testCtx())).toBe(before)
    expect(cookedInFreePlace('nope', 'g-chicken', 'roast')(before, testCtx())).toBe(before)
    expect(cookedInFreePlace('week', 'g-chicken', 'pie')(removed, testCtx())).toBe(removed)
    expect(cookedInFreePlace('week', 'g-chicken', 'nope')(removed, testCtx())).toBe(removed)
  })
})

describe('swapChoices and swapDish', () => {
  const before = docWith({
    recipes: [
      ...recipes,
      recipe('burger', 'Burger', 'beef'),
      recipe('old', 'Old roast', 'chicken', { deleted: true }),
    ],
    plans: [week],
    dishes: [
      dish('tonight', 'roast'),
      dish('either', 'roast', { groupId: 'g-either' }),
      dish('carried', 'stew', { groupId: null }),
      dish('done', 'curry', { outcome: cookedOn('2027-01-05') }),
    ],
  })
  const choices = (dishId: string) => ids(swapChoices(before, before.dishes[dishId] as Dish))

  test("offers the other recipes the dish's group allows, by name", () => {
    expect(choices('tonight')).toEqual(['curry', 'soup'])
    expect(choices('either')).toEqual(['curry', 'soup', 'mapo'])
  })

  test('a dish outside the groups can be swapped for a recipe of the same protein', () => {
    expect(choices('carried')).toEqual(['burger'])
  })

  test('swapDish puts the recipe in the place of the dish', () => {
    const after = swapDish('tonight', 'soup')(before, testCtx())
    expect(after.dishes.tonight).toEqual({
      ...before.dishes.tonight,
      recipeId: 'soup',
      updatedAt: 99,
    })
    expect(planDishes(after, 'week')).toHaveLength(4)
  })

  test('only a waiting dish is swapped, and only for one of its choices', () => {
    expect(swapDish('tonight', 'stew')(before, testCtx())).toBe(before)
    expect(swapDish('tonight', 'roast')(before, testCtx())).toBe(before)
    expect(swapDish('tonight', 'old')(before, testCtx())).toBe(before)
    expect(swapDish('done', 'soup')(before, testCtx())).toBe(before)
    expect(swapDish('nope', 'soup')(before, testCtx())).toBe(before)
  })
})

describe('setOutcomeDay', () => {
  const before = weekWith(
    dish('cooked', 'roast', { outcome: { kind: 'cooked', on: '2027-01-06', insteadOf: 'soup' } }),
    dish('swapped', 'curry', { outcome: leftoversOf('stew') }),
    dish('out', 'soup', { outcome: { kind: 'ateOut', on: '2027-01-06', what: 'Pizza' } }),
    dish('waiting', 'soup'),
    dish('removed', 'soup', { deleted: true, outcome: cookedOn('2027-01-05') }),
  )

  test('moves a cooked dish, leftovers and a meal out to another day and keeps the rest', () => {
    const cooked = setOutcomeDay('cooked', '2027-01-04')(before, testCtx())
    expect(cooked.dishes.cooked).toEqual({
      ...before.dishes.cooked,
      outcome: { kind: 'cooked', on: '2027-01-04', insteadOf: 'soup' },
      updatedAt: 99,
    })
    const swapped = setOutcomeDay('swapped', '2027-01-05')(before, testCtx())
    expect(swapped.dishes.swapped?.outcome).toEqual({ ...leftoversOf('stew'), on: '2027-01-05' })
    const out = setOutcomeDay('out', '2026-12-31')(before, testCtx())
    expect(out.dishes.out?.outcome).toEqual({ kind: 'ateOut', on: '2026-12-31', what: 'Pizza' })
  })

  test('today is fine, a day to come is not', () => {
    expect(setOutcomeDay('swapped', '2027-01-06')(before, testCtx())).toBe(before)
    const earlier = setOutcomeDay('cooked', '2027-01-05')(before, testCtx())
    expect(
      setOutcomeDay('cooked', '2027-01-06')(earlier, testCtx()).dishes.cooked?.outcome?.on,
    ).toBe('2027-01-06')
    expect(setOutcomeDay('cooked', '2027-01-07')(before, testCtx())).toBe(before)
  })

  test('nothing changes for the same day, a day that does not exist, or a dish that is not done', () => {
    expect(setOutcomeDay('cooked', '2027-01-06')(before, testCtx())).toBe(before)
    expect(setOutcomeDay('cooked', '2027-02-30')(before, testCtx())).toBe(before)
    expect(setOutcomeDay('cooked', 'yesterday')(before, testCtx())).toBe(before)
    expect(setOutcomeDay('waiting', '2027-01-05')(before, testCtx())).toBe(before)
    expect(setOutcomeDay('removed', '2027-01-04')(before, testCtx())).toBe(before)
    expect(setOutcomeDay('nope', '2027-01-05')(before, testCtx())).toBe(before)
  })
})

describe('cookedDays', () => {
  test('lists every day the recipe was cooked, latest first', () => {
    const doc = docWith({
      recipes,
      plans: [week, plan('removed-plan', [], { deleted: true })],
      dishes: [
        dish('a', 'roast', { outcome: cookedOn('2027-01-05') }),
        dish('b', 'roast', { outcome: cookedOn('2027-01-09') }),
        dish('c', 'roast', { outcome: cookedOn('2026-12-30') }),
        dish('twice', 'roast', { outcome: cookedOn('2027-01-05') }),
        dish('leftovers', 'stew', { outcome: leftoversOf('roast') }),
        dish('removed', 'roast', { outcome: cookedOn('2027-01-08'), deleted: true }),
        dish('gone', 'roast', { planId: 'removed-plan', outcome: cookedOn('2027-01-10') }),
      ],
    })
    expect(cookedDays(doc, 'roast')).toEqual([
      '2027-01-09',
      '2027-01-05',
      '2027-01-05',
      '2026-12-30',
    ])
    expect(cookedDays(doc, 'stew')).toEqual([])
    expect(cookedDays(doc, 'nope')).toEqual([])
  })
})

describe('byRecipeOrder', () => {
  // Roast twice (last on 5 Jan), curry and stew once (last on 9 Jan and 1 Dec), soup and mapo never.
  const doc = weekWith(
    dish('a', 'roast', { outcome: cookedOn('2027-01-05') }),
    dish('b', 'roast', { outcome: cookedOn('2026-12-20') }),
    dish('c', 'curry', { outcome: cookedOn('2027-01-09') }),
    dish('d', 'stew', { outcome: cookedOn('2026-12-01') }),
  )
  const sorted = (order: 'name' | 'longest' | 'most') =>
    ids(recipes.toSorted(byRecipeOrder(doc, order)))

  test('A to Z', () => {
    expect(sorted('name')).toEqual(['stew', 'curry', 'soup', 'mapo', 'roast'])
  })

  test('longest since cooked: never cooked first, then the oldest, ties from A to Z', () => {
    expect(sorted('longest')).toEqual(['soup', 'mapo', 'stew', 'roast', 'curry'])
  })

  test('most cooked first, ties from A to Z', () => {
    expect(sorted('most')).toEqual(['roast', 'stew', 'curry', 'soup', 'mapo'])
  })
})
