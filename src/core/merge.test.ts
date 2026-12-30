import { describe, expect, test } from 'vitest'
import { emptyDoc, putRow } from './doc'
import { latestStamp, mergeDocs, nextStamp, sameRows } from './merge'
import type { Doc, Recipe } from './types'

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
