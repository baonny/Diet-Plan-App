import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { afterEach, describe, expect, test } from 'vitest'
import { emptyDoc, putRow } from '../core/doc'
import { SCHEMA_VERSION, type Doc, type Recipe } from '../core/types'
import type { SyncMemory } from '../sync/ports'
import { openDb, type Db } from './db'

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

function recipe(id: string, name: string, updatedAt: number): Recipe {
  return {
    id,
    updatedAt,
    deleted: false,
    name,
    mainProteinId: 'beef',
    otherProteinIds: [],
    ingredients: [],
    steps: [],
    link: null,
    photoId: null,
  }
}

/** Frozen, so a database that changed the doc it was given would throw. */
function docWith(...recipes: Recipe[]): Doc {
  return deepFreeze(recipes.reduce((doc, row) => putRow(doc, 'recipes', row), emptyDoc()))
}

function recipeNames(doc: Doc | null): string[] {
  return Object.values(doc?.recipes ?? {})
    .map((row) => row.name)
    .sort()
}

let databases = 0
const opened: Db[] = []

/** Every test gets its own database. */
function freshName(): string {
  databases += 1
  return `db-test-${databases}`
}

async function open(name: string): Promise<Db> {
  const db = await openDb(name)
  opened.push(db)
  return db
}

/** Writes a record behind the app's back, the way a different version of the app could. */
async function writeRaw(name: string, key: 'doc' | 'sync', value: unknown): Promise<void> {
  const raw = await openDB(name)
  await raw.put('kv', value, key)
  raw.close()
}

async function readRaw(name: string, key: 'doc' | 'sync'): Promise<unknown> {
  const raw = await openDB(name)
  const value: unknown = await raw.get('kv', key)
  raw.close()
  return value
}

afterEach(() => {
  for (const db of opened.splice(0)) db.close()
})

describe('the saved data', () => {
  test('is null before anything is saved', async () => {
    const db = await open(freshName())
    expect(await db.readDoc()).toBeNull()
  })

  test('comes back as it was saved, also after closing and reopening', async () => {
    const name = freshName()
    const doc = docWith(recipe('a', 'Stew', 5))
    const db = await open(name)

    expect(await db.mergeAndSave(doc)).toEqual(doc)
    db.close()

    expect(await (await open(name)).readDoc()).toEqual(doc)
  })

  test('two writers saving at the same moment both keep their rows', async () => {
    const name = freshName()
    const oneTab = await open(name)
    const otherTab = await open(name)

    const [, second] = await Promise.all([
      oneTab.mergeAndSave(docWith(recipe('a', 'Stew', 5))),
      otherTab.mergeAndSave(docWith(recipe('b', 'Curry', 7))),
    ])

    expect(recipeNames(second)).toEqual(['Curry', 'Stew'])
    expect(recipeNames(await oneTab.readDoc())).toEqual(['Curry', 'Stew'])
  })

  test('the newer copy of a row stays, whichever is saved last', async () => {
    const db = await open(freshName())
    await db.mergeAndSave(docWith(recipe('a', 'Beef stew', 9)))

    const saved = await db.mergeAndSave(docWith(recipe('a', 'Stew', 5)))

    expect(recipeNames(saved)).toEqual(['Beef stew'])
    expect(recipeNames(await db.readDoc())).toEqual(['Beef stew'])
  })

  test('data this version cannot read is refused and left untouched', async () => {
    const name = freshName()
    const db = await open(name)
    const fromANewerVersion = { ...emptyDoc(), schemaVersion: SCHEMA_VERSION + 1 }
    await writeRaw(name, 'doc', fromANewerVersion)

    await expect(db.readDoc()).rejects.toThrow('could not be read')
    await expect(db.mergeAndSave(docWith(recipe('a', 'Stew', 5)))).rejects.toThrow(
      'could not be read',
    )
    expect(await readRaw(name, 'doc')).toEqual(fromANewerVersion)
  })

  test('data saved by version 1 of the app opens, and is saved back as this version', async () => {
    const name = freshName()
    const { app, proteins, recipes, plans, dishes, groceryTicks } = docWith(recipe('a', 'Stew', 5))
    const version1 = { app, schemaVersion: 1, proteins, recipes, plans, dishes, groceryTicks }
    const db = await open(name)
    await writeRaw(name, 'doc', version1)

    expect(await db.readDoc()).toEqual(docWith(recipe('a', 'Stew', 5)))

    const saved = await db.mergeAndSave(docWith(recipe('b', 'Curry', 7)))
    expect(recipeNames(saved)).toEqual(['Curry', 'Stew'])
    expect(await readRaw(name, 'doc')).toEqual(saved)
    expect(saved.schemaVersion).toBe(SCHEMA_VERSION)
  })
})

describe('photos', () => {
  test('are kept under their id', async () => {
    const db = await open(freshName())
    await db.putPhoto('p1', new Blob(['stew'], { type: 'image/jpeg' }))
    await db.putPhoto('p2', new Blob(['curry'], { type: 'image/jpeg' }))

    const photo = await db.getPhoto('p1')
    expect(photo?.type).toBe('image/jpeg')
    expect(await photo?.text()).toBe('stew')
    expect(await db.listPhotoIds()).toEqual(['p1', 'p2'])
  })

  test('can be erased, and erasing one that is not there does nothing', async () => {
    const db = await open(freshName())
    await db.putPhoto('p1', new Blob(['stew']))
    await db.putPhoto('p2', new Blob(['curry']))

    await db.deletePhoto('p1')
    await db.deletePhoto('missing')

    expect(await db.getPhoto('p1')).toBeUndefined()
    expect(await db.listPhotoIds()).toEqual(['p2'])
  })

  test('a photo that was never saved is undefined', async () => {
    const db = await open(freshName())
    expect(await db.getPhoto('missing')).toBeUndefined()
    expect(await db.listPhotoIds()).toEqual([])
  })
})

describe('what sync remembers', () => {
  const nothingYet: SyncMemory = { settings: null, uploadedPhotoIds: [], lastSyncedAt: null }
  const memory: SyncMemory = {
    settings: { owner: 'someone', repo: 'dinner-data', token: 'secret' },
    uploadedPhotoIds: ['p1'],
    lastSyncedAt: 1_800_000_000_000,
  }

  test('starts with sync switched off and nothing uploaded', async () => {
    const db = await open(freshName())
    expect(await db.readSyncMemory()).toEqual(nothingYet)
  })

  test('comes back as it was saved, next to the data', async () => {
    const name = freshName()
    const doc = docWith(recipe('a', 'Stew', 5))
    const db = await open(name)
    await db.writeSyncMemory(memory)
    await db.mergeAndSave(doc)
    db.close()

    const reopened = await open(name)
    expect(await reopened.readSyncMemory()).toEqual(memory)
    expect(await reopened.readDoc()).toEqual(doc)
  })

  test('starts over when what was saved makes no sense', async () => {
    const name = freshName()
    const db = await open(name)
    await writeRaw(name, 'sync', { settings: 'on' })

    expect(await db.readSyncMemory()).toEqual(nothingYet)
  })
})

test('steps aside at once when a later version of the app needs to change the storage', async () => {
  const name = freshName()
  let told = 0
  opened.push(
    await openDb(name, () => {
      told += 1
    }),
  )

  // Without stepping aside, this would wait for as long as the first one stays open.
  const later = await openDB(name, 2)
  later.close()

  expect(told).toBe(1)
})

test('the database is called "dinner-plan" unless another name is given', async () => {
  opened.push(await openDb())

  const names = (await indexedDB.databases()).map((database) => database.name)
  expect(names).toContain('dinner-plan')
})
