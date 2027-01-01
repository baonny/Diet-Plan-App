import { describe, expect, test } from 'vitest'
import { emptyDoc, putRow } from '../../core/doc'
import { addProtein, removeProtein } from '../../core/proteins'
import type { Doc, Group } from '../../core/types'
import {
  isEitherOr,
  planRows,
  rowsToSave,
  sameDays,
  sameProteins,
  startingRows,
  withNewProteins,
} from './rows'

/** Hands out "row-1", "row-2" ... so the ids in the results can be told apart. */
function rowIds() {
  let next = 1
  return () => `row-${next++}`
}

const group = (id: string, proteinIds: string[], count: number): Group => ({
  id,
  proteinIds,
  count,
})

/** The starter proteins without the ones named, as if the user had removed them. */
function docWithout(...removed: string[]): Doc {
  return removed.reduce(
    (doc, id) => removeProtein(id)(doc, { stamp: 1, today: '2027-01-04', newId: rowIds() }),
    emptyDoc(),
  )
}

describe('sameProteins', () => {
  test('is true for the same proteins in any order', () => {
    expect(sameProteins(['chicken', 'tofu'], ['tofu', 'chicken'])).toBe(true)
    expect(sameProteins(['beef'], ['beef'])).toBe(true)
  })

  test('is false when one list has a protein the other lacks', () => {
    expect(sameProteins(['chicken', 'tofu'], ['chicken', 'fish'])).toBe(false)
    expect(sameProteins(['chicken', 'tofu'], ['chicken'])).toBe(false)
    expect(sameProteins(['chicken'], ['chicken', 'tofu'])).toBe(false)
  })
})

describe('isEitherOr', () => {
  test('is true for a group of two or more proteins', () => {
    expect(isEitherOr(group('a', ['chicken', 'tofu'], 2))).toBe(true)
    expect(isEitherOr(group('b', ['chicken'], 2))).toBe(false)
  })
})

describe('startingRows', () => {
  test('with nothing suggested, every protein in use gets a row without days, A to Z', () => {
    expect(startingRows(emptyDoc(), [], rowIds())).toEqual([
      group('row-1', ['beef'], 0),
      group('row-2', ['chicken'], 0),
      group('row-3', ['fish'], 0),
      group('row-4', ['pork'], 0),
      group('row-5', ['tofu'], 0),
    ])
  })

  test('a suggested one-protein group sets the days of that protein', () => {
    const rows = startingRows(emptyDoc(), [group('s1', ['chicken'], 3)], rowIds())
    expect(rows.map((row) => [row.proteinIds[0], row.count])).toEqual([
      ['beef', 0],
      ['chicken', 3],
      ['fish', 0],
      ['pork', 0],
      ['tofu', 0],
    ])
  })

  test('suggested either-or groups come after the proteins, as they were suggested', () => {
    const suggested = [group('s1', ['tofu', 'fish'], 2), group('s2', ['beef'], 1)]
    const rows = startingRows(emptyDoc(), suggested, rowIds())
    expect(rows).toHaveLength(6)
    expect(rows[0]).toEqual(group('row-1', ['beef'], 1))
    expect(rows[5]).toEqual(group('s1', ['tofu', 'fish'], 2))
  })

  test('a removed protein has no row', () => {
    const rows = startingRows(docWithout('pork', 'tofu'), [], rowIds())
    expect(rows.map((row) => row.proteinIds[0])).toEqual(['beef', 'chicken', 'fish'])
  })

  test('a protein added by the user has a row', () => {
    const doc = putRow(emptyDoc(), 'proteins', {
      id: 'eggs',
      updatedAt: 1,
      deleted: false,
      name: 'Eggs',
    })
    const rows = startingRows(doc, [], rowIds())
    expect(rows.map((row) => row.proteinIds[0])).toContain('eggs')
  })

  test('one-protein groups for the same protein are added up in its row', () => {
    const suggested = [group('s1', ['chicken'], 2), group('s2', ['chicken'], 3)]
    const rows = startingRows(emptyDoc(), suggested, rowIds())
    expect(rows.find((row) => row.proteinIds[0] === 'chicken')?.count).toBe(5)
    expect(rows).toHaveLength(5)
  })

  test('either-or groups with the same proteins become one row with all their days', () => {
    const suggested = [
      group('s1', ['chicken', 'fish'], 2),
      group('s2', ['fish', 'chicken'], 1),
      group('s3', ['chicken', 'tofu'], 4),
    ]
    const rows = startingRows(emptyDoc(), suggested, rowIds())
    expect(rows.filter(isEitherOr)).toEqual([
      group('s1', ['chicken', 'fish'], 3),
      group('s3', ['chicken', 'tofu'], 4),
    ])
  })

  test('leaves the suggestion it was given alone', () => {
    const suggested = [group('s1', ['chicken', 'fish'], 2), group('s2', ['fish', 'chicken'], 1)]
    const copy = structuredClone(suggested)
    startingRows(emptyDoc(), suggested, rowIds())
    expect(suggested).toEqual(copy)
  })
})

describe('rowsToSave', () => {
  const usual = [
    group('s1', ['beef'], 1),
    group('s2', ['chicken'], 0),
    group('s3', ['chicken', 'tofu', 'fish'], 3),
  ]

  test('keeps the rows with days, and the rows without that the plan before had', () => {
    const rows = [
      group('beef', ['beef'], 1),
      group('pork', ['pork'], 0),
      group('chicken', ['chicken'], 0),
      group('fish', ['fish'], 0),
      group('flex', ['fish', 'tofu', 'chicken'], 0),
      group('new', ['beef', 'pork'], 2),
    ]
    expect(rowsToSave(rows, usual).map(({ id }) => id)).toEqual(['beef', 'chicken', 'flex', 'new'])
  })

  test('with nothing suggested, keeps only the rows with days', () => {
    const rows = [group('beef', ['beef'], 7), group('pork', ['pork'], 0)]
    expect(rowsToSave(rows, [])).toEqual([group('beef', ['beef'], 7)])
  })
})

describe('planRows', () => {
  const beef = group('g1', ['beef'], 2)
  const flex = group('g2', ['chicken', 'tofu'], 5)

  test('keeps the groups of the plan as they are, the either-or groups last', () => {
    const rows = planRows(emptyDoc(), [flex, beef], rowIds())
    expect(rows[0]).toBe(beef)
    expect(rows.at(-1)).toBe(flex)
  })

  test('adds a row without days for every protein in use that has no group of its own', () => {
    expect(planRows(emptyDoc(), [flex, beef], rowIds()).slice(1, -1)).toEqual([
      group('row-1', ['chicken'], 0),
      group('row-2', ['fish'], 0),
      group('row-3', ['pork'], 0),
      group('row-4', ['tofu'], 0),
    ])
  })

  test('keeps the group of a removed protein, and adds no row for one', () => {
    const rows = planRows(docWithout('beef', 'pork'), [beef], rowIds())
    expect(rows.map((row) => row.proteinIds[0])).toEqual(['beef', 'chicken', 'fish', 'tofu'])
  })
})

describe('sameDays', () => {
  const groups = [group('g1', ['beef'], 2), group('g2', ['chicken', 'tofu'], 5)]

  test('is true while only rows without days were added', () => {
    expect(sameDays([...groups, group('new', ['fish'], 0)], groups)).toBe(true)
  })

  test('is false once a day has moved', () => {
    expect(sameDays([group('g1', ['beef'], 3), group('g2', ['chicken', 'tofu'], 4)], groups)).toBe(
      false,
    )
  })

  test('is false when a group was added or has lost all its days', () => {
    expect(sameDays([...groups, group('new', ['fish'], 1)], groups)).toBe(false)
    expect(sameDays([group('g1', ['beef'], 2), group('g2', ['chicken', 'tofu'], 0)], groups)).toBe(
      false,
    )
  })
})

describe('withNewProteins', () => {
  const ids = () => {
    let next = 0
    return () => `row-${next++}`
  }

  test('a protein added while the step is open gets a row with no days, before the either-or groups', () => {
    const doc = emptyDoc()
    const eitherOr: Group = { id: 'flex', proteinIds: ['chicken', 'tofu'], count: 5 }
    const rows = [...startingRows(doc, [], ids()), eitherOr]
    const added = addProtein('Lamb')(doc, { stamp: 5, today: '2027-01-04', newId: () => 'x' })

    const after = withNewProteins(added, rows, () => 'new-row')
    expect(after).toHaveLength(rows.length + 1)
    expect(after.at(-1)).toBe(eitherOr)
    expect(after.at(-2)).toEqual({ id: 'new-row', proteinIds: ['lamb'], count: 0 })
  })

  test('gives the same rows back when every protein has its row', () => {
    const doc = emptyDoc()
    const rows = startingRows(doc, [], ids())
    expect(withNewProteins(doc, rows, ids())).toBe(rows)
  })
})
