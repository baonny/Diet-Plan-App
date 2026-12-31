import { describe, expect, test } from 'vitest'
import { emptyDoc, parseDoc, putRow } from './doc'
import { groceryKey, groceryList, setGroceryTick } from './grocery'
import type { Command, Dish, Doc, Recipe } from './types'

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

/** Every doc in these tests is frozen, so a function that changed its input would throw. */
function apply(doc: Doc, command: Command, stamp = 5): Doc {
  return deepFreeze(command(deepFreeze(doc), { stamp, today: '2026-12-30', newId: () => 'unused' }))
}

function recipe(id: string, name: string, ingredients: [string, string | null][]): Recipe {
  return {
    id,
    updatedAt: 1,
    deleted: false,
    name,
    mainProteinId: 'beef',
    otherProteinIds: [],
    ingredients: ingredients.map(([ingredient, amount]) => ({ name: ingredient, amount })),
    steps: [],
    link: null,
    photoId: null,
  }
}

function dish(id: string, recipeId: string, changes: Partial<Dish> = {}): Dish {
  return {
    id,
    updatedAt: 1,
    deleted: false,
    planId: 'plan',
    recipeId,
    groupId: 'group',
    outcome: null,
    ...changes,
  }
}

const stew = recipe('stew', 'Stew', [
  ['Onion', '1'],
  ['Garlic', '2 cloves'],
  ['Olive oil', '2 tbsp'],
  ['Salt', null],
])
const curry = recipe('curry', 'Curry', [
  ['garlic', '3 cloves'],
  ['olive   OIL', '1 tbsp'],
  ['Coconut milk', '1 can'],
  ['salt', null],
])

function docWith(recipes: Recipe[], dishes: Dish[]): Doc {
  const withRecipes = recipes.reduce((doc, row) => putRow(doc, 'recipes', row), emptyDoc())
  return deepFreeze(dishes.reduce((doc, row) => putRow(doc, 'dishes', row), withRecipes))
}

const stewAndCurry = docWith([stew, curry], [dish('d1', 'stew'), dish('d2', 'curry')])

function names(doc: Doc, planId = 'plan'): string[] {
  return groceryList(doc, planId).map((line) => line.name)
}

describe('groceryKey', () => {
  test('ignores capitals and extra spaces', () => {
    expect(groceryKey('  Olive \t OIL ')).toBe('olive oil')
    expect(groceryKey('olive oil')).toBe('olive oil')
  })

  test('folds look-alike characters into their plain form', () => {
    expect(groceryKey('ｔｏｆｕ')).toBe('tofu')
    expect(groceryKey('ﬁsh')).toBe('fish')
  })
})

describe('groceryList', () => {
  test('merges an ingredient whatever its capitals and spacing, amounts side by side', () => {
    expect(groceryList(stewAndCurry, 'plan')).toEqual([
      {
        key: 'coconut milk',
        name: 'Coconut milk',
        amounts: ['1 can'],
        recipeNames: ['Curry'],
        ticked: false,
      },
      {
        key: 'garlic',
        name: 'Garlic',
        amounts: ['2 cloves', '3 cloves'],
        recipeNames: ['Stew', 'Curry'],
        ticked: false,
      },
      {
        key: 'olive oil',
        name: 'Olive oil',
        amounts: ['2 tbsp', '1 tbsp'],
        recipeNames: ['Stew', 'Curry'],
        ticked: false,
      },
      { key: 'onion', name: 'Onion', amounts: ['1'], recipeNames: ['Stew'], ticked: false },
      { key: 'salt', name: 'Salt', amounts: [], recipeNames: ['Stew', 'Curry'], ticked: false },
    ])
  })

  test('a recipe picked twice counts twice', () => {
    const doc = docWith([stew], [dish('d1', 'stew'), dish('d2', 'stew')])
    expect(groceryList(doc, 'plan').find((line) => line.key === 'garlic')).toEqual({
      key: 'garlic',
      name: 'Garlic',
      amounts: ['2 cloves', '2 cloves'],
      recipeNames: ['Stew'],
      ticked: false,
    })
  })

  test('cooked dishes, dishes swapped for leftovers and removed dishes drop off', () => {
    const salad = recipe('salad', 'Salad', [['Lettuce', '1']])
    const pie = recipe('pie', 'Fish pie', [['Cod', '400 g']])
    const doc = docWith(
      [stew, curry, salad, pie],
      [
        dish('d1', 'stew', { outcome: { kind: 'cooked', on: '2026-12-28' } }),
        dish('d2', 'curry', {
          outcome: { kind: 'leftovers', on: '2026-12-29', fromRecipeId: 'stew' },
        }),
        dish('d3', 'pie', { deleted: true }),
        dish('d4', 'salad'),
      ],
    )
    expect(names(doc)).toEqual(['Lettuce'])
  })

  test('only the dishes of that plan count', () => {
    const doc = docWith(
      [stew, curry],
      [dish('d1', 'stew'), dish('d2', 'curry', { planId: 'other' })],
    )
    expect(names(doc)).toEqual(['Garlic', 'Olive oil', 'Onion', 'Salt'])
    expect(names(doc, 'other')).toEqual(['Coconut milk', 'garlic', 'olive   OIL', 'salt'])
    expect(names(doc, 'no-such-plan')).toEqual([])
  })

  test('a removed recipe that is still planned counts, and a dish with no recipe is skipped', () => {
    const doc = docWith([{ ...stew, deleted: true }], [dish('d1', 'stew'), dish('d2', 'missing')])
    expect(names(doc)).toEqual(['Garlic', 'Olive oil', 'Onion', 'Salt'])
  })

  test('ticked lines stay ticked and move below the others, each part from A to Z', () => {
    const ticked = apply(
      apply(stewAndCurry, setGroceryTick('plan', 'onion', true)),
      setGroceryTick('plan', 'garlic', true),
    )
    expect(groceryList(ticked, 'plan').map((line) => [line.name, line.ticked])).toEqual([
      ['Coconut milk', false],
      ['Olive oil', false],
      ['Salt', false],
      ['Garlic', true],
      ['Onion', true],
    ])

    const unticked = apply(ticked, setGroceryTick('plan', 'garlic', false))
    expect(names(unticked)).toEqual(['Coconut milk', 'Garlic', 'Olive oil', 'Salt', 'Onion'])
  })

  test('a tick belongs to one plan', () => {
    const doc = docWith([stew], [dish('d1', 'stew'), dish('d2', 'stew', { planId: 'other' })])
    const ticked = apply(doc, setGroceryTick('plan', 'garlic', true))
    expect(groceryList(ticked, 'plan').find((line) => line.key === 'garlic')?.ticked).toBe(true)
    expect(groceryList(ticked, 'other').find((line) => line.key === 'garlic')?.ticked).toBe(false)
  })

  test('a tick for a line that is no longer needed is ignored', () => {
    const ticked = apply(stewAndCurry, setGroceryTick('plan', 'onion', true))
    const stewCooked = deepFreeze(
      putRow(
        ticked,
        'dishes',
        dish('d1', 'stew', { outcome: { kind: 'cooked', on: '2026-12-30' } }),
      ),
    )
    expect(groceryList(stewCooked, 'plan').map((line) => [line.name, line.ticked])).toEqual([
      ['Coconut milk', false],
      ['garlic', false],
      ['olive   OIL', false],
      ['salt', false],
    ])
  })
})

describe('setGroceryTick', () => {
  test('ticking saves a row for that plan and line, and unticking keeps it as removed', () => {
    const ticked = apply(stewAndCurry, setGroceryTick('plan', 'olive oil', true), 7)
    expect(ticked.groceryTicks).toEqual({
      'plan|olive oil': {
        id: 'plan|olive oil',
        updatedAt: 7,
        deleted: false,
        planId: 'plan',
        key: 'olive oil',
      },
    })

    const unticked = apply(ticked, setGroceryTick('plan', 'olive oil', false), 9)
    expect(unticked.groceryTicks['plan|olive oil']).toMatchObject({ updatedAt: 9, deleted: true })

    const tickedAgain = apply(unticked, setGroceryTick('plan', 'olive oil', true), 11)
    expect(tickedAgain.groceryTicks['plan|olive oil']).toMatchObject({
      updatedAt: 11,
      deleted: false,
    })
    expect(Object.keys(tickedAgain.groceryTicks)).toHaveLength(1)
  })

  test('ticks are saved with the rest of the data, so they are still there after a reload', () => {
    const ticked = apply(stewAndCurry, setGroceryTick('plan', 'garlic', true))
    const reloaded = parseDoc(JSON.parse(JSON.stringify(ticked)))
    expect(reloaded).toEqual({ ok: true, doc: ticked })
  })

  test('nothing changes when the line is already that way', () => {
    expect(apply(stewAndCurry, setGroceryTick('plan', 'onion', false))).toBe(stewAndCurry)

    const ticked = apply(stewAndCurry, setGroceryTick('plan', 'onion', true))
    expect(apply(ticked, setGroceryTick('plan', 'onion', true))).toBe(ticked)

    const unticked = apply(ticked, setGroceryTick('plan', 'onion', false))
    expect(apply(unticked, setGroceryTick('plan', 'onion', false))).toBe(unticked)
  })
})
