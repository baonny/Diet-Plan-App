import { describe, expect, test } from 'vitest'
import { emptyDoc, putRow } from './doc'
import { latestStamp, mergeDocs, nextStamp, sameRows } from './merge'
import type { Doc, GroceryTick, Plan, Recipe } from './types'

function recipe(id: string, name: string, updatedAt: number, deleted = false): Recipe {
  return {
    id,
    updatedAt,
    deleted,
    name,
    mainProteinId: 'beef',
    otherProteinIds: [],
    ingredients: [],
    steps: [],
    link: null,
    photoId: null,
  }
}

function docWith(...recipes: Recipe[]): Doc {
  return recipes.reduce((doc, row) => putRow(doc, 'recipes', row), emptyDoc())
}

describe('mergeDocs', () => {
  test('keeps rows that only one side has', () => {
    const merged = mergeDocs(docWith(recipe('a', 'Stew', 5)), docWith(recipe('b', 'Curry', 7)))
    expect(Object.keys(merged.recipes).sort()).toEqual(['a', 'b'])
  })

  test('the newer copy of a row wins, whichever side it is on', () => {
    const older = docWith(recipe('a', 'Stew', 5))
    const newer = docWith(recipe('a', 'Beef stew', 9))
    expect(mergeDocs(older, newer).recipes.a?.name).toBe('Beef stew')
    expect(mergeDocs(newer, older).recipes.a?.name).toBe('Beef stew')
  })

  test('a newer removal beats an older edit, and a newer edit brings a row back', () => {
    const edited = docWith(recipe('a', 'Stew', 5))
    const removed = docWith(recipe('a', 'Stew', 9, true))
    expect(mergeDocs(edited, removed).recipes.a?.deleted).toBe(true)

    const restored = docWith(recipe('a', 'Stew', 12, false))
    expect(mergeDocs(removed, restored).recipes.a?.deleted).toBe(false)
  })

  test('equal stamps are settled the same way in both directions', () => {
    const one = docWith(recipe('a', 'Stew', 5))
    const two = docWith(recipe('a', 'Soup', 5))
    expect(mergeDocs(one, two)).toEqual(mergeDocs(two, one))
  })

  test('merging is repeatable and order does not matter across three copies', () => {
    const a = docWith(recipe('a', 'Stew', 5), recipe('b', 'Curry', 1))
    const b = docWith(recipe('a', 'Beef stew', 9), recipe('c', 'Tacos', 4))
    const c = docWith(recipe('b', 'Green curry', 8), recipe('c', 'Tacos', 2, true))

    const left = mergeDocs(mergeDocs(a, b), c)
    const right = mergeDocs(a, mergeDocs(c, b))
    expect(sameRows(left, right)).toBe(true)
    expect(sameRows(mergeDocs(left, left), left)).toBe(true)
    expect(sameRows(mergeDocs(left, a), left)).toBe(true)
  })

  test('starter proteins are the same row on every device', () => {
    const merged = mergeDocs(emptyDoc(), emptyDoc())
    expect(sameRows(merged, emptyDoc())).toBe(true)
  })
})

describe('rows whose fields were written in a different order', () => {
  const stew = recipe('a', 'Stew', 5)
  const { id, ...rest } = stew
  // The same recipe as it comes back from the synced file: same content, other field order.
  const reordered = docWith({ ...rest, id })

  test('count as the same rows', () => {
    expect(sameRows(docWith(stew), reordered)).toBe(true)
  })

  test('do not change which copy wins a tie', () => {
    const soup = docWith(recipe('a', 'Soup', 5))
    expect(mergeDocs(reordered, soup).recipes.a?.name).toBe(
      mergeDocs(docWith(stew), soup).recipes.a?.name,
    )
  })
})

describe('sameRows', () => {
  test('spots a changed row and a missing row', () => {
    const base = docWith(recipe('a', 'Stew', 5))
    expect(sameRows(base, docWith(recipe('a', 'Stew', 5)))).toBe(true)
    expect(sameRows(base, docWith(recipe('a', 'Stew', 6)))).toBe(false)
    expect(sameRows(base, emptyDoc())).toBe(false)
    expect(sameRows(emptyDoc(), base)).toBe(false)
  })
})

describe('stamps', () => {
  test('latestStamp finds the newest row in any table', () => {
    expect(latestStamp(emptyDoc())).toBe(0)
    expect(latestStamp(docWith(recipe('a', 'Stew', 5), recipe('b', 'Curry', 42)))).toBe(42)
  })

  test('nextStamp follows the clock but never goes back behind what was seen', () => {
    expect(nextStamp(100, 500)).toBe(500)
    expect(nextStamp(900, 500)).toBe(901)
  })
})

describe('a row that is gone for good', () => {
  const gone: Recipe = { ...recipe('a', 'Stew', 5, true), gone: true }

  test('beats every other copy, also a newer one', () => {
    const edited = docWith(recipe('a', 'Beef stew', 9))
    expect(mergeDocs(docWith(gone), edited).recipes.a).toEqual(gone)
    expect(mergeDocs(edited, docWith(gone)).recipes.a).toEqual(gone)
  })

  test('of two such copies the newer one stays', () => {
    const later: Recipe = { ...gone, updatedAt: 7 }
    expect(mergeDocs(docWith(gone), docWith(later)).recipes.a).toEqual(later)
    expect(mergeDocs(docWith(later), docWith(gone)).recipes.a).toEqual(later)
  })

  test('merging stays repeatable and the order still does not matter', () => {
    const a = docWith(gone)
    const b = docWith(recipe('a', 'Beef stew', 9))
    const c = docWith(recipe('a', 'Stew', 12, true))
    const left = mergeDocs(mergeDocs(a, b), c)
    expect(sameRows(left, mergeDocs(c, mergeDocs(b, a)))).toBe(true)
    expect(sameRows(left, a)).toBe(true)
  })
})

describe('old grocery ticks', () => {
  const at = (day: string) => Date.parse(`${day}T12:00:00Z`)
  /** A week plan that ends on 10 January, with one line ticked during it. */
  const week: Plan = {
    id: 'week',
    updatedAt: at('2027-01-03'),
    deleted: false,
    kind: 'week',
    startDate: '2027-01-04',
    groups: [],
  }
  function tick(key: string, on: string, planId = 'week'): GroceryTick {
    return { id: `${planId}|${key}`, updatedAt: at(on), deleted: false, planId, key }
  }
  function docOn(day: string, ...ticks: GroceryTick[]): Doc {
    const withPlan = putRow(docWith(recipe('latest-change', 'Stew', at(day))), 'plans', week)
    return ticks.reduce((doc, row) => putRow(doc, 'groceryTicks', row), withPlan)
  }
  const kept = (doc: Doc) => Object.keys(mergeDocs(doc, emptyDoc()).groceryTicks)

  test('are dropped once their plan ended more than two months ago', () => {
    const onion = tick('onion', '2027-01-06')
    expect(kept(docOn('2027-03-10', onion))).toEqual(['week|onion'])
    expect(kept(docOn('2027-03-14', onion))).toEqual([])
  })

  test('a line that was unticked is dropped the same way', () => {
    const unticked = { ...tick('onion', '2027-01-06'), deleted: true }
    expect(kept(docOn('2027-03-14', unticked))).toEqual([])
  })

  test('a tick made lately on an old plan stays until it is that old itself', () => {
    const late = tick('onion', '2027-03-01')
    expect(kept(docOn('2027-03-14', late))).toEqual(['week|onion'])
    expect(kept(docOn('2027-05-10', late))).toEqual([])
  })

  test('a tick whose plan is not known here is kept', () => {
    expect(kept(docOn('2027-06-01', tick('onion', '2027-01-06', 'elsewhere')))).toEqual([
      'elsewhere|onion',
    ])
  })

  test('every device drops the same rows, whichever way round and however often it merges', () => {
    const mine = docOn('2027-01-08', tick('onion', '2027-01-06'), tick('salt', '2027-01-07'))
    const theirs = docOn('2027-03-20', tick('garlic', '2027-03-19'))
    const merged = mergeDocs(mine, theirs)
    expect(Object.keys(merged.groceryTicks)).toEqual(['week|garlic'])
    expect(sameRows(merged, mergeDocs(theirs, mine))).toBe(true)
    expect(sameRows(mergeDocs(merged, mine), merged)).toBe(true)
    expect(sameRows(mergeDocs(mine, mergeDocs(theirs, mine)), merged)).toBe(true)
  })
})
