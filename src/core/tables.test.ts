import { describe, expect, test } from 'vitest'
import { emptyDoc } from './doc'
import { latestStamp, mergeDocs, sameRows } from './merge'
import { TABLES, type Ctx, type Doc, type RowOf, type TableName } from './types'
import { undoOf } from './undo'

/** One valid row for every table, so a table that a function leaves out shows up. */
const ROWS: { [T in TableName]: RowOf<T> } = {
  proteins: { id: 'eggs', updatedAt: 5, deleted: false, name: 'Eggs' },
  recipes: {
    id: 'stew',
    updatedAt: 5,
    deleted: false,
    name: 'Stew',
    mainProteinId: 'beef',
    otherProteinIds: [],
    ingredients: [],
    steps: [],
    link: null,
    photoId: null,
  },
  plans: {
    id: 'last',
    updatedAt: 5,
    deleted: false,
    kind: 'week',
    startDate: '2027-01-04',
    groups: [{ id: 'g', proteinIds: ['beef'], count: 7 }],
  },
  dishes: {
    id: 'dish',
    updatedAt: 5,
    deleted: false,
    planId: 'last',
    recipeId: 'stew',
    groupId: 'g',
    outcome: null,
  },
  groceryTicks: { id: 'last|salt', updatedAt: 5, deleted: false, planId: 'last', key: 'salt' },
  groceryItems: {
    id: 'last|foil',
    updatedAt: 5,
    deleted: false,
    planId: 'last',
    name: 'Foil',
    ticked: false,
  },
  groceryHabits: {
    id: 'salt',
    updatedAt: 5,
    deleted: false,
    name: 'Salt',
    usuallyAtHome: true,
    shop: 'Costco',
  },
  days: {
    id: '2027-01-05',
    updatedAt: 5,
    deleted: false,
    feeling: 'bad',
    stomachAche: true,
    bloating: false,
    note: 'Too much chilli',
    ate: null,
  },
}

function withRow(
  doc: Doc,
  table: TableName,
  change: { updatedAt?: number; deleted?: boolean } = {},
): Doc {
  return { ...doc, [table]: { ...doc[table], [ROWS[table].id]: { ...ROWS[table], ...change } } }
}

const ctx = (stamp: number): Ctx => ({ stamp, today: '2027-01-11', newId: () => 'new' })

describe.each(TABLES)('the %s table', (table) => {
  const id = ROWS[table].id

  test('is merged: a row only one side has is kept, and the newer copy wins', () => {
    const mine = withRow(emptyDoc(), table)
    const theirs = withRow(emptyDoc(), table, { updatedAt: 9, deleted: true })
    expect(mergeDocs(emptyDoc(), mine)[table][id]).toEqual(ROWS[table])
    expect(mergeDocs(mine, emptyDoc())[table][id]).toEqual(ROWS[table])
    expect(mergeDocs(mine, theirs)[table][id]?.updatedAt).toBe(9)
    expect(mergeDocs(theirs, mine)[table][id]?.updatedAt).toBe(9)
  })

  test('counts when two copies are compared', () => {
    const base = withRow(emptyDoc(), table)
    expect(sameRows(base, withRow(emptyDoc(), table))).toBe(true)
    expect(sameRows(base, withRow(emptyDoc(), table, { updatedAt: 6 }))).toBe(false)
    expect(sameRows(base, emptyDoc())).toBe(false)
  })

  test('counts for the newest stamp', () => {
    expect(latestStamp(withRow(emptyDoc(), table, { updatedAt: 42 }))).toBe(42)
  })

  test('is covered by undo', () => {
    const before = withRow(emptyDoc(), table)
    const after = withRow(before, table, { updatedAt: 10, deleted: true })
    const undone = undoOf(before, after)(after, ctx(11))
    expect(undone[table][id]).toEqual({ ...ROWS[table], updatedAt: 11 })
  })
})
