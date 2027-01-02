import { describe, expect, test } from 'vitest'
import { emptyDoc, live, parseDoc, proteinId, putRow } from './doc'
import { SCHEMA_VERSION } from './types'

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
    const newer = { ...emptyDoc(), schemaVersion: SCHEMA_VERSION + 1 }
    expect(parseDoc(newer)).toEqual({ ok: false, reason: 'newer' })
  })

  test('rejects a version that never existed', () => {
    expect(parseDoc({ ...emptyDoc(), schemaVersion: 0 })).toEqual({ ok: false, reason: 'invalid' })
    expect(parseDoc({ ...emptyDoc(), schemaVersion: 1.5 })).toEqual({
      ok: false,
      reason: 'invalid',
    })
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

describe('a file written by version 1 of the app', () => {
  /** Every kind of row version 1 could write, exactly as it wrote them. */
  const version1 = {
    app: 'dinner-plan',
    schemaVersion: 1,
    proteins: { beef: { id: 'beef', updatedAt: 0, deleted: false, name: 'Beef' } },
    recipes: {
      stew: {
        id: 'stew',
        updatedAt: 3,
        deleted: false,
        name: 'Stew',
        mainProteinId: 'beef',
        otherProteinIds: ['tofu'],
        ingredients: [{ name: 'Onion', amount: '2' }],
        steps: ['Chop', 'Simmer'],
        link: 'https://example.com/stew',
        photoId: 'photo-1',
      },
    },
    plans: {
      week: {
        id: 'week',
        updatedAt: 4,
        deleted: false,
        kind: 'week',
        startDate: '2027-01-04',
        groups: [{ id: 'g', proteinIds: ['beef'], count: 7 }],
      },
    },
    dishes: {
      cooked: {
        id: 'cooked',
        updatedAt: 5,
        deleted: false,
        planId: 'week',
        recipeId: 'stew',
        groupId: 'g',
        outcome: { kind: 'cooked', on: '2027-01-05' },
      },
      swapped: {
        id: 'swapped',
        updatedAt: 6,
        deleted: false,
        planId: 'week',
        recipeId: 'stew',
        groupId: null,
        outcome: { kind: 'leftovers', on: '2027-01-06', fromRecipeId: 'stew' },
        carriedFrom: { planId: 'earlier', groupId: null },
      },
    },
    groceryTicks: {
      'week|onion': {
        id: 'week|onion',
        updatedAt: 7,
        deleted: false,
        planId: 'week',
        key: 'onion',
      },
    },
  }

  test('opens as this version, with every row as it was and the new tables empty', () => {
    expect(parseDoc(JSON.parse(JSON.stringify(version1)))).toEqual({
      ok: true,
      doc: {
        ...version1,
        schemaVersion: SCHEMA_VERSION,
        groceryItems: {},
        groceryHabits: {},
        days: {},
      },
    })
  })

  test('is still checked: a row with the wrong shape is refused', () => {
    const broken = { ...version1, recipes: { a: { id: 'a', name: 'Stew' } } }
    expect(parseDoc(broken)).toEqual({ ok: false, reason: 'invalid' })
    expect(parseDoc({ ...version1, settings: {} })).toEqual({ ok: false, reason: 'invalid' })
  })

  test('is left as it was given', () => {
    const file = JSON.parse(JSON.stringify(version1)) as unknown
    parseDoc(file)
    expect(file).toEqual(version1)
  })
})

describe('the shapes version 2 added', () => {
  test('are accepted, and stay strict', () => {
    const doc = {
      ...emptyDoc(),
      recipes: {
        gone: {
          id: 'gone',
          updatedAt: 9,
          deleted: true,
          gone: true,
          name: 'Stew',
          mainProteinId: 'beef',
          otherProteinIds: [],
          ingredients: [],
          steps: [],
          link: null,
          photoId: null,
          notes: 'Better the next day',
        },
      },
      dishes: {
        out: {
          id: 'out',
          updatedAt: 9,
          deleted: false,
          planId: 'week',
          recipeId: 'gone',
          groupId: null,
          outcome: { kind: 'ateOut', on: '2027-01-05', what: null },
        },
        other: {
          id: 'other',
          updatedAt: 9,
          deleted: false,
          planId: 'week',
          recipeId: 'gone',
          groupId: null,
          outcome: { kind: 'cooked', on: '2027-01-05', insteadOf: 'stew' },
        },
      },
      groceryTicks: {
        'week|salt': {
          id: 'week|salt',
          updatedAt: 9,
          deleted: false,
          planId: 'week',
          key: 'salt',
          atHome: true,
        },
      },
      groceryItems: {
        'week|foil': {
          id: 'week|foil',
          updatedAt: 9,
          deleted: false,
          planId: 'week',
          name: 'Foil',
          ticked: true,
        },
      },
      days: {
        '2027-01-05': {
          id: '2027-01-05',
          updatedAt: 9,
          deleted: false,
          feeling: 'so-so',
          stomachAche: false,
          bloating: true,
          note: null,
          ate: 'Pizza',
        },
      },
    }
    expect(parseDoc(doc)).toEqual({ ok: true, doc })

    const day = doc.days['2027-01-05']
    const withDay = (changed: object) => ({ ...doc, days: { '2027-01-05': changed } })
    expect(parseDoc(withDay({ ...day, feeling: 'awful' })).ok).toBe(false)
    expect(parseDoc(withDay({ ...day, id: 'yesterday' })).ok).toBe(false)
    expect(parseDoc(withDay({ ...day, mood: 3 })).ok).toBe(false)
    const goneFalse = { ...doc, recipes: { gone: { ...doc.recipes.gone, gone: false } } }
    expect(parseDoc(goneFalse).ok).toBe(false)
  })
})
