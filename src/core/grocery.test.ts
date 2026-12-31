import { describe, expect, test } from 'vitest'
import { emptyDoc, parseDoc, putRow } from './doc'
import {
  addGroceryItem,
  groceryItems,
  groceryKey,
  groceryList,
  removeGroceryItem,
  setGroceryAtHome,
  setGroceryItemTick,
  setGroceryTick,
} from './grocery'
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

/** A line nobody has ticked. */
const toBuy = { ticked: false, atHome: false, neededFor: [] }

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
  test('merges an ingredient whatever its capitals and spacing, and adds up its amounts', () => {
    expect(groceryList(stewAndCurry, 'plan')).toEqual([
      {
        key: 'coconut milk',
        name: 'Coconut milk',
        amounts: ['1 can'],
        recipeNames: ['Curry'],
        ...toBuy,
      },
      {
        key: 'garlic',
        name: 'Garlic',
        amounts: ['5 cloves'],
        recipeNames: ['Stew', 'Curry'],
        ...toBuy,
      },
      {
        key: 'olive oil',
        name: 'Olive oil',
        amounts: ['3 tbsp'],
        recipeNames: ['Stew', 'Curry'],
        ...toBuy,
      },
      { key: 'onion', name: 'Onion', amounts: ['1'], recipeNames: ['Stew'], ...toBuy },
      { key: 'salt', name: 'Salt', amounts: [], recipeNames: ['Stew', 'Curry'], ...toBuy },
    ])
  })

  test('a recipe picked twice counts twice', () => {
    const doc = docWith([stew], [dish('d1', 'stew'), dish('d2', 'stew')])
    expect(groceryList(doc, 'plan').find((line) => line.key === 'garlic')).toEqual({
      key: 'garlic',
      name: 'Garlic',
      amounts: ['4 cloves'],
      recipeNames: ['Stew'],
      ...toBuy,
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

describe('have it at home', () => {
  const line = (doc: Doc, key: string) =>
    groceryList(doc, 'plan').find((other) => other.key === key)

  test('takes a line off "to buy" and says why', () => {
    const atHome = apply(stewAndCurry, setGroceryAtHome('plan', 'salt', true), 7)
    expect(atHome.groceryTicks['plan|salt']).toEqual({
      id: 'plan|salt',
      updatedAt: 7,
      deleted: false,
      planId: 'plan',
      key: 'salt',
      atHome: true,
    })
    expect(line(atHome, 'salt')).toMatchObject({ ticked: true, atHome: true })
    expect(line(atHome, 'onion')).toMatchObject({ ticked: false, atHome: false })
    expect(parseDoc(JSON.parse(JSON.stringify(atHome)))).toEqual({ ok: true, doc: atHome })
  })

  test('a line is bought or at home, never both, and either can go back to "to buy"', () => {
    const atHome = apply(stewAndCurry, setGroceryAtHome('plan', 'salt', true), 7)
    const bought = apply(atHome, setGroceryTick('plan', 'salt', true), 8)
    expect(line(bought, 'salt')).toMatchObject({ ticked: true, atHome: false })
    expect(bought.groceryTicks['plan|salt']).not.toHaveProperty('atHome')

    const homeAgain = apply(bought, setGroceryAtHome('plan', 'salt', true), 9)
    expect(line(homeAgain, 'salt')).toMatchObject({ ticked: true, atHome: true })

    const back = apply(homeAgain, setGroceryAtHome('plan', 'salt', false), 10)
    expect(line(back, 'salt')).toMatchObject({ ticked: false, atHome: false })
    expect(line(apply(atHome, setGroceryTick('plan', 'salt', false), 8), 'salt')?.ticked).toBe(
      false,
    )
  })

  test('nothing changes when the line is already that way', () => {
    expect(apply(stewAndCurry, setGroceryAtHome('plan', 'salt', false))).toBe(stewAndCurry)
    const atHome = apply(stewAndCurry, setGroceryAtHome('plan', 'salt', true))
    expect(apply(atHome, setGroceryAtHome('plan', 'salt', true))).toBe(atHome)
  })
})

describe('a ticked line and a dish chosen later', () => {
  const line = (doc: Doc, key: string) =>
    groceryList(doc, 'plan').find((other) => other.key === key)
  const stewOnly = docWith([stew, curry], [dish('d1', 'stew')])
  const bought = apply(
    apply(stewOnly, setGroceryTick('plan', 'garlic', true), 5),
    setGroceryTick('plan', 'onion', true),
    6,
  )
  const curryChosen = deepFreeze(putRow(bought, 'dishes', dish('d2', 'curry', { updatedAt: 8 })))

  test('the line goes back to "to buy", for the dish that needs more of it', () => {
    expect(line(curryChosen, 'garlic')).toEqual({
      key: 'garlic',
      name: 'Garlic',
      amounts: ['5 cloves'],
      recipeNames: ['Stew', 'Curry'],
      ticked: false,
      atHome: false,
      neededFor: ['Curry'],
    })
    expect(names(curryChosen).indexOf('Garlic')).toBeLessThan(names(curryChosen).indexOf('Onion'))
  })

  test('a line the new dish does not need stays ticked', () => {
    expect(line(curryChosen, 'onion')).toMatchObject({ ticked: true, neededFor: [] })
  })

  test('ticking it again covers the new dish too', () => {
    const again = apply(curryChosen, setGroceryTick('plan', 'garlic', true), 9)
    expect(again.groceryTicks['plan|garlic']?.updatedAt).toBe(9)
    expect(line(again, 'garlic')).toMatchObject({ ticked: true, neededFor: [] })
  })

  test('a dish that was changed after the tick counts as chosen later', () => {
    const swapped = deepFreeze(putRow(bought, 'dishes', dish('d1', 'curry', { updatedAt: 8 })))
    expect(line(swapped, 'garlic')).toMatchObject({ ticked: false, neededFor: ['Curry'] })
  })

  test('what is at home stays at home', () => {
    const atHome = apply(stewOnly, setGroceryAtHome('plan', 'salt', true), 5)
    const later = deepFreeze(putRow(atHome, 'dishes', dish('d2', 'curry', { updatedAt: 8 })))
    expect(line(later, 'salt')).toMatchObject({ ticked: true, atHome: true, neededFor: [] })
  })

  test('it can be marked as at home instead of bought again', () => {
    const atHome = apply(curryChosen, setGroceryAtHome('plan', 'garlic', true), 9)
    expect(line(atHome, 'garlic')).toMatchObject({ ticked: true, atHome: true, neededFor: [] })
  })
})

describe("the user's own grocery items", () => {
  const withFoil = apply(stewAndCurry, addGroceryItem('plan', '  Kitchen foil '), 7)

  test('are kept with the list of the plan they were added to', () => {
    expect(groceryItems(withFoil, 'plan')).toEqual([
      {
        id: 'plan|kitchen foil',
        updatedAt: 7,
        deleted: false,
        planId: 'plan',
        name: 'Kitchen foil',
        ticked: false,
      },
    ])
    expect(groceryItems(withFoil, 'other')).toEqual([])
    expect(parseDoc(JSON.parse(JSON.stringify(withFoil)))).toEqual({ ok: true, doc: withFoil })
  })

  test('an empty name adds nothing, and neither does an item that is on the list already', () => {
    expect(apply(stewAndCurry, addGroceryItem('plan', '   '))).toBe(stewAndCurry)
    expect(apply(withFoil, addGroceryItem('plan', 'kitchen  FOIL'))).toBe(withFoil)
  })

  test('can be ticked and unticked; those still to buy come first, each part A to Z', () => {
    const three = apply(
      apply(withFoil, addGroceryItem('plan', 'Bin bags')),
      addGroceryItem('plan', 'Soap'),
    )
    const ticked = apply(three, setGroceryItemTick('plan|bin bags', true), 9)
    expect(groceryItems(ticked, 'plan').map((item) => [item.name, item.ticked])).toEqual([
      ['Kitchen foil', false],
      ['Soap', false],
      ['Bin bags', true],
    ])
    expect(apply(ticked, setGroceryItemTick('plan|bin bags', true))).toBe(ticked)
    const unticked = apply(ticked, setGroceryItemTick('plan|bin bags', false), 10)
    expect(groceryItems(unticked, 'plan').map((item) => item.name)).toEqual([
      'Bin bags',
      'Kitchen foil',
      'Soap',
    ])
    expect(apply(ticked, setGroceryItemTick('nope', true))).toBe(ticked)
  })

  test('can be removed, and added again', () => {
    const ticked = apply(withFoil, setGroceryItemTick('plan|kitchen foil', true), 8)
    const removed = apply(ticked, removeGroceryItem('plan|kitchen foil'), 9)
    expect(groceryItems(removed, 'plan')).toEqual([])
    expect(apply(removed, removeGroceryItem('plan|kitchen foil'))).toBe(removed)
    expect(apply(removed, setGroceryItemTick('plan|kitchen foil', false))).toBe(removed)

    const again = apply(removed, addGroceryItem('plan', 'Kitchen foil'), 11)
    expect(groceryItems(again, 'plan')).toMatchObject([{ name: 'Kitchen foil', ticked: false }])
    expect(Object.keys(again.groceryItems)).toHaveLength(1)
  })
})
