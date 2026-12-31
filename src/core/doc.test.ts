import { describe, expect, test } from 'vitest'
import { emptyDoc, live, parseDoc, proteinId, putRow } from './doc'

describe('proteinId', () => {
  test('is the same for the same name however it is typed', () => {
    expect(proteinId('Beans & lentils')).toBe('beans-lentils')
    expect(proteinId('  paneer / CHEESE ')).toBe('paneer-cheese')
    expect(proteinId('Eggs')).toBe(proteinId('eggs'))
  })
})

describe('emptyDoc', () => {
  test('starts with the five starter proteins', () => {
    const names = live(emptyDoc().proteins).map((protein) => protein.name)
    expect(names).toEqual(['Beef', 'Pork', 'Chicken', 'Fish', 'Tofu'])
  })
})

describe('putRow', () => {
  test('returns a new doc and leaves the old one alone', () => {
    const before = emptyDoc()
    const after = putRow(before, 'proteins', {
      id: 'eggs',
      updatedAt: 3,
      deleted: false,
      name: 'Eggs',
    })
    expect(after.proteins.eggs?.name).toBe('Eggs')
    expect(before.proteins.eggs).toBeUndefined()
  })
})

describe('parseDoc', () => {
  test('accepts what the app itself wrote', () => {
    const result = parseDoc(JSON.parse(JSON.stringify(emptyDoc())))
    expect(result).toEqual({ ok: true, doc: emptyDoc() })
  })

  test('rejects a file that is not from this app', () => {
    expect(parseDoc(null)).toEqual({ ok: false, reason: 'not-ours' })
    expect(parseDoc({ hello: 'world' })).toEqual({ ok: false, reason: 'not-ours' })
  })

  test('refuses data written by a newer version of the app', () => {
    expect(parseDoc({ ...emptyDoc(), schemaVersion: 2 })).toEqual({ ok: false, reason: 'newer' })
  })

  test('rejects a row with a field this version does not know, so it is never saved without it', () => {
    const recipe = {
      id: 'a',
      updatedAt: 1,
      deleted: false,
      name: 'Stew',
      mainProteinId: 'beef',
      otherProteinIds: [],
      ingredients: [],
      steps: [],
      link: null,
      photoId: null,
    }
    const known = { ...emptyDoc(), recipes: { a: recipe } }
    expect(parseDoc(known).ok).toBe(true)
    const unknown = { ...emptyDoc(), recipes: { a: { ...recipe, servings: 4 } } }
    expect(parseDoc(unknown)).toEqual({ ok: false, reason: 'invalid' })
    expect(parseDoc({ ...emptyDoc(), settings: {} })).toEqual({ ok: false, reason: 'invalid' })
  })

  test('rejects rows with the wrong shape', () => {
    const broken = { ...emptyDoc(), recipes: { a: { id: 'a', name: 'Stew' } } }
    expect(parseDoc(broken)).toEqual({ ok: false, reason: 'invalid' })
  })
})
