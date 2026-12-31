import { describe, expect, test } from 'vitest'
import { emptyDoc } from '../../core/doc'
import type { Dish, Doc, Outcome, Recipe } from '../../core/types'
import { dishesByPlace, focusAfterMove, leaving, listsAsOf, recipeName } from './dishOrder'

function recipe(id: string, name: string, mainProteinId: string): Recipe {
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
  }
}

function dish(id: string, recipeId: string, outcome: Outcome | null = null): Dish {
  return { id, updatedAt: 1, deleted: false, planId: 'plan', recipeId, groupId: null, outcome }
}

const cookedOn = (on: string): Outcome => ({ kind: 'cooked', on })

function docWith(dishes: Dish[]): Doc {
  const recipes = [
    recipe('stew', 'Beef stew', 'beef'),
    recipe('bulgogi', 'Bulgogi', 'beef'),
    recipe('curry', 'Chicken curry', 'chicken'),
    recipe('tacos', 'Fish tacos', 'fish'),
  ]
  return {
    ...emptyDoc(),
    recipes: Object.fromEntries(recipes.map((row) => [row.id, row])),
    dishes: Object.fromEntries(dishes.map((row) => [row.id, row])),
  }
}

const ids = (dishes: Dish[]) => dishes.map((row) => row.id)

describe('recipeName', () => {
  test('names a recipe, also one that was removed', () => {
    const doc = docWith([])
    expect(recipeName(doc, 'stew')).toBe('Beef stew')
    expect(
      recipeName({ ...doc, recipes: { stew: { ...doc.recipes.stew!, deleted: true } } }, 'stew'),
    ).toBe('Beef stew')
  })

  test('says so when the recipe is not on this device', () => {
    expect(recipeName(docWith([]), 'gone')).toBe('Unknown recipe')
  })
})

describe('dishesByPlace', () => {
  test('lists the dishes to cook by main protein, then by name', () => {
    const doc = docWith([
      dish('a', 'tacos'),
      dish('b', 'curry'),
      dish('c', 'stew'),
      dish('d', 'bulgogi'),
    ])
    expect(ids(dishesByPlace(doc, 'plan').toCook)).toEqual(['c', 'd', 'b', 'a'])
  })

  test('lists the done dishes latest first, then by name', () => {
    const doc = docWith([
      dish('a', 'tacos', cookedOn('2027-01-04')),
      dish('b', 'curry', cookedOn('2027-01-06')),
      dish('c', 'stew', { kind: 'leftovers', on: '2027-01-06', fromRecipeId: 'curry' }),
      dish('d', 'bulgogi'),
    ])
    const lists = dishesByPlace(doc, 'plan')
    expect(ids(lists.done)).toEqual(['c', 'b', 'a'])
    expect(ids(lists.toCook)).toEqual(['d'])
  })

  test('keeps two dishes of one recipe in a fixed order', () => {
    const doc = docWith([dish('z', 'stew'), dish('y', 'stew')])
    expect(ids(dishesByPlace(doc, 'plan').toCook)).toEqual(['y', 'z'])
  })

  test('leaves out removed dishes and the dishes of other plans', () => {
    const doc = docWith([
      dish('a', 'stew'),
      { ...dish('b', 'curry'), deleted: true },
      { ...dish('c', 'tacos'), planId: 'other' },
    ])
    expect(ids(dishesByPlace(doc, 'plan').toCook)).toEqual(['a'])
  })

  test('still lists a dish whose recipe is missing', () => {
    const doc = docWith([dish('a', 'stew'), dish('b', 'gone')])
    expect(ids(dishesByPlace(doc, 'plan').toCook)).toEqual(['b', 'a'])
  })
})

describe('listsAsOf', () => {
  test('keeps every dish in the list it was in, showing what it is now', () => {
    const before = docWith([dish('a', 'stew'), dish('b', 'curry', cookedOn('2027-01-04'))])
    const now = docWith([dish('a', 'stew', cookedOn('2027-01-05')), dish('b', 'curry')])

    const lists = listsAsOf(before, now, 'plan')

    expect(lists.toCook).toEqual([now.dishes.a])
    expect(lists.done).toEqual([now.dishes.b])
  })

  test('drops a dish that has been removed since', () => {
    const before = docWith([dish('a', 'stew'), dish('b', 'curry')])
    const now = docWith([dish('a', 'stew'), { ...dish('b', 'curry'), deleted: true }])
    expect(ids(listsAsOf(before, now, 'plan').toCook)).toEqual(['a'])
  })
})

describe('focusAfterMove', () => {
  const cooked = cookedOn('2027-01-05')

  test('is null for a row that stays in its list', () => {
    const lists = { toCook: [dish('a', 'stew'), dish('b', 'curry')], done: [] }
    expect(focusAfterMove(lists, 'a')).toBeNull()
  })

  test('is null for a dish that is not shown', () => {
    expect(focusAfterMove({ toCook: [dish('a', 'stew')], done: [] }, 'nope')).toBeNull()
  })

  test('goes to the next row that stays', () => {
    const next = dish('c', 'tacos')
    const lists = {
      toCook: [dish('a', 'stew', cooked), dish('b', 'curry', cooked), next],
      done: [],
    }
    expect(focusAfterMove(lists, 'a')).toBe(next)
  })

  test('goes to the nearest row before when no later row stays', () => {
    const previous = dish('b', 'curry')
    const lists = {
      toCook: [
        dish('a', 'stew'),
        previous,
        dish('c', 'tacos', cooked),
        dish('d', 'bulgogi', cooked),
      ],
      done: [],
    }
    expect(focusAfterMove(lists, 'c')).toBe(previous)
  })

  test('goes to the list the row moves to when its own list empties', () => {
    expect(focusAfterMove({ toCook: [dish('a', 'stew', cooked)], done: [] }, 'a')).toBe('done')
    expect(focusAfterMove({ toCook: [], done: [dish('a', 'stew')] }, 'a')).toBe('toCook')
  })

  test('works the same for a row that leaves the done list', () => {
    const next = dish('b', 'curry', cooked)
    expect(focusAfterMove({ toCook: [], done: [dish('a', 'stew'), next] }, 'a')).toBe(next)
  })
})

describe('leaving', () => {
  test('lists the rows that are shown in one list but belong in the other', () => {
    const ticked = dish('a', 'stew', cookedOn('2027-01-05'))
    const unticked = dish('c', 'tacos')
    const lists = {
      toCook: [ticked, dish('b', 'curry')],
      done: [unticked, dish('d', 'bulgogi', cookedOn('2027-01-04'))],
    }
    expect(leaving(lists)).toEqual([ticked, unticked])
  })

  test('is empty when every row is where it belongs', () => {
    const lists = {
      toCook: [dish('a', 'stew')],
      done: [dish('b', 'curry', cookedOn('2027-01-05'))],
    }
    expect(leaving(lists)).toEqual([])
  })
})
