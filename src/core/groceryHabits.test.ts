import { describe, expect, test } from 'vitest'
import { emptyDoc, parseDoc, putRow } from './doc'
import { groceryList, setGroceryAtHome, setGroceryTick } from './grocery'
import {
  AT_HOME_BANK,
  groceryHabit,
  groceryHabits,
  renameShop,
  setUsualShop,
  setUsuallyAtHome,
  shops,
  suggestedAtHome,
} from './groceryHabits'
import { mergeDocs } from './merge'
import { undoOf } from './undo'
import type { Command, Doc } from './types'

function apply(doc: Doc, command: Command, stamp = 5): Doc {
  return command(doc, { stamp, today: '2027-01-04', newId: () => 'new' })
}

/** A plan with one dish to cook that needs salt and beef. */
function planDoc(): Doc {
  let doc = putRow(emptyDoc(), 'recipes', {
    id: 'stew',
    updatedAt: 1,
    deleted: false,
    name: 'Stew',
    mainProteinId: 'beef',
    otherProteinIds: [],
    ingredients: [
      { name: 'Salt', amount: null },
      { name: 'Beef', amount: '500 g' },
    ],
    steps: [],
    link: null,
    photoId: null,
  })
  doc = putRow(doc, 'plans', {
    id: 'plan',
    updatedAt: 1,
    deleted: false,
    kind: 'week',
    startDate: '2027-01-04',
    groups: [{ id: 'g', proteinIds: ['beef'], count: 7 }],
  })
  return putRow(doc, 'dishes', {
    id: 'd1',
    updatedAt: 1,
    deleted: false,
    planId: 'plan',
    recipeId: 'stew',
    groupId: 'g',
    outcome: null,
  })
}

function saltLine(doc: Doc) {
  const { ticked, atHome } = groceryList(doc, 'plan').find((line) => line.key === 'salt')!
  return { ticked, atHome }
}

describe('what is set for an ingredient', () => {
  test('nothing, until something is set', () => {
    expect(groceryHabit(emptyDoc(), 'Salt')).toEqual({ usuallyAtHome: false, shop: null })
    expect(groceryHabits(emptyDoc())).toEqual([])
  })

  test('is found whatever the capitals and spaces, and keeps its first spelling', () => {
    const doc = apply(
      apply(emptyDoc(), setUsuallyAtHome('Soy  Sauce', true)),
      setUsualShop('soy sauce', 'Costco'),
    )

    expect(groceryHabit(doc, ' SOY sauce ')).toMatchObject({ usuallyAtHome: true, shop: 'Costco' })
    expect(groceryHabits(doc).map((habit) => habit.name)).toEqual(['Soy  Sauce'])
  })

  test('setting what is set already changes nothing', () => {
    const doc = apply(emptyDoc(), setUsuallyAtHome('Salt', true))

    expect(apply(doc, setUsuallyAtHome('Salt', true), 9)).toBe(doc)
    expect(apply(emptyDoc(), setUsualShop('Salt', '  '))).toEqual(emptyDoc())
    expect(apply(emptyDoc(), setUsuallyAtHome('  ', true))).toEqual(emptyDoc())
  })

  test('goes when nothing is set any more, and comes back when set again', () => {
    const set = apply(
      apply(emptyDoc(), setUsuallyAtHome('Salt', true)),
      setUsualShop('Salt', 'Costco'),
    )
    const onlyShop = apply(set, setUsuallyAtHome('Salt', false), 6)
    const nothing = apply(onlyShop, setUsualShop('Salt', null), 7)

    expect(groceryHabits(onlyShop)).toHaveLength(1)
    expect(groceryHabits(nothing)).toEqual([])
    expect(groceryHabit(apply(nothing, setUsuallyAtHome('Salt', true), 8), 'Salt')).toEqual(
      expect.objectContaining({ usuallyAtHome: true, shop: null }),
    )
  })

  test('can be undone', () => {
    const before = apply(emptyDoc(), setUsuallyAtHome('Salt', true))
    const after = apply(before, setUsualShop('Salt', 'Costco'), 6)

    expect(groceryHabit(apply(after, undoOf(before, after), 7), 'Salt').shop).toBeNull()
  })
})

describe('shops', () => {
  test('are listed once each, A to Z', () => {
    let doc = apply(emptyDoc(), setUsualShop('Short rib', 'Costco'))
    doc = apply(doc, setUsualShop('Bok choy', 'Asian market'))
    doc = apply(doc, setUsualShop('Eggs', 'Costco'))

    expect(shops(doc)).toEqual(['Asian market', 'Costco'])
  })

  test('a shop typed in other capitals joins the one that is there', () => {
    const doc = apply(
      apply(emptyDoc(), setUsualShop('Eggs', 'Costco')),
      setUsualShop('Milk', ' costco '),
    )

    expect(groceryHabit(doc, 'Milk').shop).toBe('Costco')
  })

  test('a shop nothing is bought at any more is gone', () => {
    const doc = apply(
      apply(emptyDoc(), setUsualShop('Eggs', 'Costco')),
      setUsualShop('Eggs', null),
      6,
    )

    expect(shops(doc)).toEqual([])
  })
})

describe('renaming a shop', () => {
  const twoShops = () => {
    let doc = apply(emptyDoc(), setUsualShop('Short rib', 'Cosco'))
    doc = apply(doc, setUsualShop('Eggs', 'Cosco'))
    return apply(doc, setUsualShop('Bok choy', 'Asian market'))
  }

  test('renames it for everything bought there, and nothing else', () => {
    const doc = apply(twoShops(), renameShop('Cosco', ' Costco '), 6)

    expect(shops(doc)).toEqual(['Asian market', 'Costco'])
    expect(groceryHabit(doc, 'Eggs').shop).toBe('Costco')
    expect(groceryHabit(doc, 'Bok choy').shop).toBe('Asian market')
  })

  test('the name of another shop moves everything to that shop', () => {
    const doc = apply(twoShops(), renameShop('Cosco', 'asian MARKET'), 6)

    expect(shops(doc)).toEqual(['Asian market'])
  })

  test('only its capitals can change', () => {
    expect(shops(apply(twoShops(), renameShop('Cosco', 'COSCO'), 6))).toContain('COSCO')
  })

  test('the same name or no name changes nothing', () => {
    const doc = twoShops()

    expect(apply(doc, renameShop('Cosco', 'Cosco'), 6)).toBe(doc)
    expect(apply(doc, renameShop('Cosco', '  '), 6)).toBe(doc)
  })
})

describe('suggestions for what is usually at home', () => {
  test('leave out what is marked already', () => {
    const doc = apply(emptyDoc(), setUsuallyAtHome('salt', true))

    expect(suggestedAtHome(emptyDoc())).toEqual(AT_HOME_BANK)
    expect(suggestedAtHome(doc)).not.toContain('Salt')
    expect(suggestedAtHome(doc)).toHaveLength(AT_HOME_BANK.length - 1)
  })
})

describe('a grocery list and what is usually at home', () => {
  test('the ingredient starts under at home, the others stay to buy', () => {
    const doc = apply(planDoc(), setUsuallyAtHome('Salt', true))

    expect(saltLine(doc)).toEqual({ ticked: true, atHome: true })
    expect(groceryList(doc, 'plan').find((line) => line.key === 'beef')).toMatchObject({
      ticked: false,
      atHome: false,
    })
  })

  test('it can go back on to buy for this plan, and stays there', () => {
    const usual = apply(planDoc(), setUsuallyAtHome('Salt', true))
    const ranOut = apply(usual, setGroceryAtHome('plan', 'salt', false), 6)

    expect(saltLine(ranOut)).toEqual({ ticked: false, atHome: false })
    expect(saltLine(apply(ranOut, setGroceryTick('plan', 'salt', true), 7))).toEqual({
      ticked: true,
      atHome: false,
    })
  })

  test('a line that was ticked or put back before it was marked stays as it was', () => {
    const bought = apply(planDoc(), setGroceryTick('plan', 'salt', true))
    const putBack = apply(bought, setGroceryTick('plan', 'salt', false), 6)

    expect(saltLine(apply(bought, setUsuallyAtHome('Salt', true), 7))).toEqual({
      ticked: true,
      atHome: false,
    })
    expect(saltLine(apply(putBack, setUsuallyAtHome('Salt', true), 7))).toEqual({
      ticked: false,
      atHome: false,
    })
  })

  test('no longer usual: an untouched line is back on to buy', () => {
    const usual = apply(planDoc(), setUsuallyAtHome('Salt', true))

    expect(saltLine(apply(usual, setUsuallyAtHome('Salt', false), 6))).toEqual({
      ticked: false,
      atHome: false,
    })
  })
})

describe('older files and other devices', () => {
  test('a file written by version 2 opens with nothing set', () => {
    const { groceryHabits: _, ...rest } = planDoc()
    const parsed = parseDoc({ ...rest, schemaVersion: 2 })

    expect(parsed).toEqual({ ok: true, doc: planDoc() })
  })

  test('what two devices set for different ingredients is all kept', () => {
    const phone = apply(emptyDoc(), setUsuallyAtHome('Salt', true))
    const mac = apply(emptyDoc(), setUsualShop('Eggs', 'Costco'), 6)

    expect(groceryHabits(mergeDocs(phone, mac)).map((habit) => habit.name)).toEqual([
      'Eggs',
      'Salt',
    ])
  })
})
