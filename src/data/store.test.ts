import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { updateDay } from '../core/diary'
import { emptyDoc, putRow } from '../core/doc'
import { addGroceryItem } from '../core/grocery'
import { removeRecipe, removeRecipeForGood } from '../core/recipes'
import {
  SCHEMA_VERSION,
  type Command,
  type Ctx,
  type Doc,
  type GroceryTick,
  type Id,
  type Plan,
  type Recipe,
} from '../core/types'
import type { SyncMemory } from '../sync/ports'
import { openDb } from './db'
import { openStore, type Store, type StoreOptions } from './store'

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

function recipe(id: Id, updatedAt: number, name = id): Recipe {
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

/** Every doc the store is handed is frozen, so a store that changed one in place would throw. */
function docWith(...recipes: Recipe[]): Doc {
  return deepFreeze(recipes.reduce((doc, row) => putRow(doc, 'recipes', row), emptyDoc()))
}

/** A change a screen could make: adds a recipe, or renames it when it is already there. */
function saveRecipe(id: Id, name = id): Command {
  return (doc, ctx) => deepFreeze(putRow(doc, 'recipes', recipe(id, ctx.stamp, name)))
}

function recipeIds(doc: Doc | null): Id[] {
  return Object.keys(doc?.recipes ?? {}).sort()
}

let databases = 0
const opened: Store[] = []

/** Every test gets its own database. */
function freshName(): string {
  databases += 1
  return `store-test-${databases}`
}

async function open(options: StoreOptions): Promise<Store> {
  const store = await openStore(options)
  opened.push(store)
  return store
}

/** What is on disk, read the way a newly opened tab would. */
async function savedDoc(name: string): Promise<Doc | null> {
  const db = await openDb(name)
  const doc = await db.readDoc()
  db.close()
  return doc
}

/** Data this version of the app cannot read. */
const fromANewerVersion = { ...emptyDoc(), schemaVersion: SCHEMA_VERSION + 1 }

/** Swaps the saved data behind the app's back, the way a different version of the app could. */
async function replaceSavedDoc(name: string, value: unknown): Promise<void> {
  const raw = await openDB(name)
  await raw.put('kv', value, 'doc')
  raw.close()
}

afterEach(() => {
  for (const store of opened.splice(0)) store.close()
  vi.restoreAllMocks()
})

describe('dispatch', () => {
  test('changes the data and tells listeners before it returns', async () => {
    const store = await open({ dbName: freshName() })
    const seenByListener: Id[][] = []
    store.subscribe(() => seenByListener.push(recipeIds(store.getDoc())))

    store.dispatch(saveRecipe('stew'))

    expect(seenByListener).toEqual([['stew']])
    expect(store.getDoc().recipes.stew?.name).toBe('stew')
  })

  test('a command that changes nothing does not notify or save', async () => {
    const name = freshName()
    const store = await open({ dbName: name })
    const told = vi.fn()
    store.subscribe(told)
    const before = store.getDoc()

    store.dispatch((doc) => doc)
    await store.flush()

    expect(told).not.toHaveBeenCalled()
    expect(store.getDoc()).toBe(before)
    expect(await savedDoc(name)).toBeNull()
  })

  test('changes made here are also told apart from rows that sync or another tab brought in', async () => {
    const name = freshName()
    const store = await open({ dbName: name })
    const otherTab = await open({ dbName: name })
    const told = vi.fn()
    store.subscribeOwnChanges(told)

    await store.device.mergeIn(docWith(recipe('curry', 7)))
    otherTab.dispatch(saveRecipe('soup'))
    await vi.waitFor(() => expect(recipeIds(store.getDoc())).toEqual(['curry', 'soup']))
    expect(told).not.toHaveBeenCalled()

    const undo = store.dispatch(saveRecipe('stew'))
    expect(told).toHaveBeenCalledTimes(1)
    undo()
    expect(told).toHaveBeenCalledTimes(2)
  })

  test('a listener that has unsubscribed is no longer told', async () => {
    const store = await open({ dbName: freshName() })
    const told = vi.fn()
    const unsubscribe = store.subscribe(told)

    store.dispatch(saveRecipe('stew'))
    unsubscribe()
    store.dispatch(saveRecipe('curry'))

    expect(told).toHaveBeenCalledTimes(1)
  })

  test('tells the command the time, the day it is here and how to make new ids', async () => {
    const lateEvening = new Date(2027, 0, 4, 23, 59).getTime()
    const store = await open({
      dbName: freshName(),
      now: () => lateEvening,
      newId: () => 'made-up',
    })
    const seen: Ctx[] = []

    store.dispatch((doc, ctx) => {
      seen.push(ctx)
      return doc
    })

    expect(seen[0]).toMatchObject({ stamp: lateEvening, today: '2027-01-04' })
    expect(seen[0]?.newId()).toBe('made-up')
  })

  test('makes a different id every time unless told how to', async () => {
    const store = await open({ dbName: freshName() })
    const ids: Id[] = []

    store.dispatch((doc, ctx) => {
      ids.push(ctx.newId(), ctx.newId())
      return doc
    })

    expect(ids[0]).not.toBe(ids[1])
  })
})

describe('stamps', () => {
  test('always go up, within one millisecond and when the clock goes backwards', async () => {
    let clock = 5_000
    const store = await open({ dbName: freshName(), now: () => clock })

    store.dispatch(saveRecipe('a'))
    store.dispatch(saveRecipe('b'))
    clock = 1_000
    store.dispatch(saveRecipe('c'))

    const { a, b, c } = store.getDoc().recipes
    expect([a?.updatedAt, b?.updatedAt, c?.updatedAt]).toEqual([5_000, 5_001, 5_002])
  })

  test('a change made after merging in later rows is newer than those rows', async () => {
    const store = await open({ dbName: freshName(), now: () => 1_000 })
    await store.device.mergeIn(docWith(recipe('stew', 9_000)))

    store.dispatch(saveRecipe('stew', 'Beef stew'))

    expect(store.getDoc().recipes.stew).toMatchObject({ name: 'Beef stew', updatedAt: 9_001 })
  })

  test('a change made after reopening is newer than everything that was saved', async () => {
    const name = freshName()
    const before = await open({ dbName: name, now: () => 9_000 })
    before.dispatch(saveRecipe('stew'))
    await before.flush()
    before.close()

    const after = await open({ dbName: name, now: () => 1_000 })
    after.dispatch(saveRecipe('stew', 'Beef stew'))

    expect(after.getDoc().recipes.stew).toMatchObject({ name: 'Beef stew', updatedAt: 9_001 })
  })
})

describe('saving', () => {
  test('changes survive closing and reopening', async () => {
    const name = freshName()
    const store = await open({ dbName: name })
    store.dispatch(saveRecipe('stew'))
    store.dispatch(saveRecipe('curry'))
    await store.flush()
    store.close()

    const reopened = await open({ dbName: name })
    expect(recipeIds(reopened.getDoc())).toEqual(['curry', 'stew'])
  })

  test('closing straight after a change still saves it', async () => {
    const name = freshName()
    const store = await open({ dbName: name })

    store.dispatch(saveRecipe('stew'))
    store.close()

    expect(recipeIds(await savedDoc(name))).toEqual(['stew'])
  })

  test('a change made while a save is under way is saved too', async () => {
    const name = freshName()
    const store = await open({ dbName: name })
    store.dispatch(saveRecipe('stew'))
    // One tick later the first save has started and is waiting for the disk.
    await Promise.resolve()
    store.dispatch(saveRecipe('curry'))
    await store.flush()
    store.close()

    expect(recipeIds(await savedDoc(name))).toEqual(['curry', 'stew'])
  })

  test('a save that the disk throws out at the last moment is reported and tried again', async () => {
    const name = freshName()
    const onSaveError = vi.fn()
    const store = await open({ dbName: name, onSaveError })
    // The write itself works, but the disk refuses it before it is confirmed, as a full one does.
    const put = IDBObjectStore.prototype.put
    const refused = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
      this: IDBObjectStore,
      ...args: Parameters<IDBObjectStore['put']>
    ) {
      const request = put.apply(this, args)
      request.addEventListener('success', () => this.transaction.abort())
      return request
    })

    store.dispatch(saveRecipe('stew'))
    await expect(store.flush()).rejects.toThrow()
    refused.mockRestore()
    expect(onSaveError).toHaveBeenCalledTimes(1)

    await store.flush()
    expect(recipeIds(await savedDoc(name))).toEqual(['stew'])
  })

  test('says so when a later version of the app takes over the saved data', async () => {
    const name = freshName()
    const onNewerVersion = vi.fn()
    await open({ dbName: name, onNewerVersion })

    const later = await openDB(name, 2)
    later.close()

    expect(onNewerVersion).toHaveBeenCalledTimes(1)
  })

  test('two tabs on one database both keep their changes', async () => {
    const name = freshName()
    const oneTab = await open({ dbName: name })
    const otherTab = await open({ dbName: name })

    oneTab.dispatch(saveRecipe('stew'))
    otherTab.dispatch(saveRecipe('curry'))
    await Promise.all([oneTab.flush(), otherTab.flush()])
    oneTab.close()
    otherTab.close()

    const reopened = await open({ dbName: name })
    expect(recipeIds(reopened.getDoc())).toEqual(['curry', 'stew'])
  })

  test('a save brings in rows another tab saved meanwhile and tells listeners', async () => {
    const name = freshName()
    const store = await open({ dbName: name })
    // Written straight to disk, so the store can only learn of it from its own next save.
    const otherTab = await openDb(name)
    await otherTab.mergeAndSave(docWith(recipe('curry', 7)))
    otherTab.close()
    const told = vi.fn()
    store.subscribe(told)

    store.dispatch(saveRecipe('stew'))
    await store.flush()

    expect(recipeIds(store.getDoc())).toEqual(['curry', 'stew'])
    expect(told).toHaveBeenCalledTimes(2)
  })

  test('a change saved in one tab shows up in the other without it doing anything', async () => {
    const name = freshName()
    const oneTab = await open({ dbName: name })
    const otherTab = await open({ dbName: name })
    const told = vi.fn()
    otherTab.subscribe(told)

    oneTab.dispatch(saveRecipe('stew'))

    await vi.waitFor(() => expect(recipeIds(otherTab.getDoc())).toEqual(['stew']))
    expect(told).toHaveBeenCalledTimes(1)
  })

  test('notes on a day and an own grocery item made in one tab show up in the other', async () => {
    const name = freshName()
    const oneTab = await open({ dbName: name })
    const otherTab = await open({ dbName: name })

    oneTab.dispatch(updateDay('2020-01-04', { feeling: 'bad', stomachAche: true, note: 'Sore' }))
    oneTab.dispatch(addGroceryItem('a-plan', 'Kitchen roll'))

    await vi.waitFor(() => expect(otherTab.getDoc()).toEqual(oneTab.getDoc()))
    expect(otherTab.getDoc().days['2020-01-04']).toMatchObject({ feeling: 'bad', note: 'Sore' })
    expect(Object.values(otherTab.getDoc().groceryItems)).toMatchObject([{ name: 'Kitchen roll' }])
    await oneTab.flush()
    expect(await savedDoc(name)).toEqual(oneTab.getDoc())
  })

  test('grocery ticks of a plan that ended long ago are dropped at the next save', async () => {
    const name = freshName()
    const longAgo = Date.UTC(2026, 8, 1)
    const plan: Plan = {
      id: 'week',
      updatedAt: longAgo,
      deleted: false,
      kind: 'week',
      startDate: '2026-09-01',
      groups: [],
    }
    const tick: GroceryTick = {
      id: 'week|onion',
      updatedAt: longAgo,
      deleted: false,
      planId: 'week',
      key: 'onion',
    }
    const first = await open({ dbName: name })
    first.close()
    await replaceSavedDoc(name, putRow(putRow(emptyDoc(), 'plans', plan), 'groceryTicks', tick))
    const store = await open({ dbName: name, now: () => Date.UTC(2027, 0, 4) })
    expect(Object.keys(store.getDoc().groceryTicks)).toEqual(['week|onion'])

    store.dispatch(saveRecipe('stew'))
    await store.flush()

    expect(store.getDoc().groceryTicks).toEqual({})
    expect(store.getDoc().plans.week).toEqual(plan)
    expect(await savedDoc(name)).toEqual(store.getDoc())
  })

  test('a save that fails is logged, and the change is saved once the cause is gone', async () => {
    const name = freshName()
    const store = await open({ dbName: name })
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    await replaceSavedDoc(name, fromANewerVersion)

    store.dispatch(saveRecipe('stew'))
    await expect(store.flush()).rejects.toThrow('could not be read')

    expect(logged).toHaveBeenCalledTimes(1)
    expect(recipeIds(store.getDoc())).toEqual(['stew'])

    await replaceSavedDoc(name, emptyDoc())
    await store.flush()

    expect(recipeIds(await savedDoc(name))).toEqual(['stew'])
  })

  test('does not open on saved data it cannot read', async () => {
    const name = freshName()
    const store = await open({ dbName: name })
    store.close()
    await replaceSavedDoc(name, fromANewerVersion)

    await expect(openStore({ dbName: name })).rejects.toThrow('could not be read')
  })

  test('opens on data saved by version 1 of the app and keeps every row of it', async () => {
    const name = freshName()
    const first = await open({ dbName: name })
    first.dispatch(saveRecipe('stew'))
    await first.flush()
    const { app, proteins, recipes, plans, dishes, groceryTicks } = first.getDoc()
    first.close()
    await replaceSavedDoc(name, {
      app,
      schemaVersion: 1,
      proteins,
      recipes,
      plans,
      dishes,
      groceryTicks,
    })

    const store = await open({ dbName: name })
    expect(store.getDoc()).toEqual({ ...emptyDoc(), recipes })
    store.dispatch(saveRecipe('curry'))
    await store.flush()
    expect(await savedDoc(name)).toEqual(store.getDoc())
    expect(recipeIds(store.getDoc())).toEqual(['curry', 'stew'])
  })
})

describe('the photo of a recipe removed for good', () => {
  function recipeWithPhoto(id: Id, photoId: Id): Command {
    return (doc, ctx) => putRow(doc, 'recipes', { ...recipe(id, ctx.stamp), photoId })
  }

  async function withTwoPhotos(): Promise<Store> {
    const store = await open({ dbName: freshName() })
    await store.savePhoto('p1', new Blob(['stew']))
    await store.savePhoto('p2', new Blob(['curry']))
    store.dispatch(recipeWithPhoto('stew', 'p1'))
    store.dispatch(recipeWithPhoto('curry', 'p2'))
    return store
  }

  test('is erased from this device once the removal is saved', async () => {
    const store = await withTwoPhotos()
    store.dispatch(removeRecipe('stew'))
    await store.flush()
    expect(await store.device.listPhotoIds()).toEqual(['p1', 'p2'])

    store.dispatch(removeRecipeForGood('stew'))
    await store.flush()

    expect(await store.device.listPhotoIds()).toEqual(['p2'])
  })

  test('is erased when the removal comes from another device', async () => {
    const store = await withTwoPhotos()
    const elsewhere = removeRecipeForGood('stew')(
      removeRecipe('stew')(store.getDoc(), { stamp: 8e12, today: '2027-01-04', newId: () => 'id' }),
      { stamp: 9e12, today: '2027-01-04', newId: () => 'id' },
    )

    await store.device.mergeIn(elsewhere)

    expect(await store.device.listPhotoIds()).toEqual(['p2'])
  })

  test('stays while a copy of the recipe still shows it', async () => {
    const store = await withTwoPhotos()
    store.dispatch(recipeWithPhoto('copy', 'p1'))
    store.dispatch(removeRecipe('stew'))
    store.dispatch(removeRecipeForGood('stew'))
    await store.flush()
    expect(await store.device.listPhotoIds()).toEqual(['p1', 'p2'])

    store.dispatch(removeRecipe('copy'))
    store.dispatch(removeRecipeForGood('copy'))
    await store.flush()
    expect(await store.device.listPhotoIds()).toEqual(['p2'])
  })

  test('that could not be erased does not fail the save, and goes with the next one', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onSaveError = vi.fn()
    const name = freshName()
    const store = await open({ dbName: name, onSaveError })
    await store.savePhoto('p1', new Blob(['stew']))
    store.dispatch(recipeWithPhoto('stew', 'p1'))
    store.dispatch(removeRecipe('stew'))
    const refused = vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementation(() => {
      throw new Error('The disk refused.')
    })

    store.dispatch(removeRecipeForGood('stew'))
    await store.flush()
    refused.mockRestore()

    expect(onSaveError).not.toHaveBeenCalled()
    expect(logged).toHaveBeenCalledTimes(1)
    expect((await savedDoc(name))?.recipes.stew?.gone).toBe(true)
    expect(await store.device.listPhotoIds()).toEqual(['p1'])

    store.dispatch(saveRecipe('curry'))
    await store.flush()
    expect(await store.device.listPhotoIds()).toEqual([])
  })
})

describe('the device that sync talks to', () => {
  test('mergeIn takes in the synced rows, tells listeners, saves and returns it all', async () => {
    const name = freshName()
    const store = await open({ dbName: name })
    store.dispatch(saveRecipe('stew'))
    // Wait for that save, so only mergeIn's own save can put the synced rows on disk.
    await store.flush()
    const told = vi.fn()
    store.subscribe(told)

    const merged = await store.device.mergeIn(docWith(recipe('curry', 7)))

    expect(recipeIds(merged)).toEqual(['curry', 'stew'])
    expect(store.getDoc()).toBe(merged)
    expect(store.device.getDoc()).toBe(merged)
    expect(told).toHaveBeenCalledTimes(1)
    expect(await savedDoc(name)).toEqual(merged)
  })

  test('mergeIn fails when the synced rows cannot be saved, and keeps them in memory', async () => {
    const name = freshName()
    const store = await open({ dbName: name })
    await replaceSavedDoc(name, fromANewerVersion)

    await expect(store.device.mergeIn(docWith(recipe('curry', 7)))).rejects.toThrow(
      'could not be read',
    )

    expect(recipeIds(store.getDoc())).toEqual(['curry'])
  })

  test('mergeIn of rows it already has changes nothing', async () => {
    const store = await open({ dbName: freshName() })
    store.dispatch(saveRecipe('stew'))
    const before = store.getDoc()
    const told = vi.fn()
    store.subscribe(told)

    const merged = await store.device.mergeIn(docWith(...Object.values(before.recipes)))

    expect(merged).toBe(before)
    expect(told).not.toHaveBeenCalled()
  })

  test('a saved photo is announced, whether the user added it or sync did', async () => {
    const store = await open({ dbName: freshName() })
    const announced: Id[] = []
    const unsubscribe = store.subscribePhotos((id) => announced.push(id))

    await store.savePhoto('p1', new Blob(['stew']))
    await store.device.putPhoto('p2', new Blob(['curry']))
    unsubscribe()
    await store.savePhoto('p3', new Blob(['tacos']))

    expect(announced).toEqual(['p1', 'p2'])
    expect(await store.device.listPhotoIds()).toEqual(['p1', 'p2', 'p3'])
    expect(await (await store.device.getPhoto('p2'))?.text()).toBe('curry')
  })

  test('keeps what sync remembers', async () => {
    const name = freshName()
    const memory: SyncMemory = {
      settings: { owner: 'someone', repo: 'dinner-data', token: 'secret' },
      uploadedPhotoIds: ['p1'],
      lastSyncedAt: 1_800_000_000_000,
    }
    const store = await open({ dbName: name })
    await store.device.saveSyncMemory(memory)
    store.close()

    const reopened = await open({ dbName: name })
    expect(await reopened.device.loadSyncMemory()).toEqual(memory)
  })
})

describe('undo', () => {
  test('dispatch hands back a way to take the change back', async () => {
    const name = freshName()
    const store = await open({ dbName: name })

    const undo = store.dispatch(saveRecipe('stew'))
    expect(store.getDoc().recipes.stew?.deleted).toBe(false)

    undo()
    await store.flush()

    expect(store.getDoc().recipes.stew?.deleted).toBe(true)
    expect((await savedDoc(name))?.recipes.stew?.deleted).toBe(true)
  })

  test('taking back an earlier change leaves a later one alone', async () => {
    const store = await open({ dbName: freshName() })

    const undoStew = store.dispatch(saveRecipe('stew'))
    store.dispatch(saveRecipe('curry'))
    undoStew()

    expect(store.getDoc().recipes.stew?.deleted).toBe(true)
    expect(store.getDoc().recipes.curry?.deleted).toBe(false)
  })

  test('a change that did nothing has nothing to take back', async () => {
    const store = await open({ dbName: freshName() })
    const told = vi.fn()
    store.subscribe(told)

    store.dispatch((doc) => doc)()

    expect(told).not.toHaveBeenCalled()
  })
})

describe('a save that fails', () => {
  test('is reported to the app instead of the console when the app asks for it', async () => {
    const name = freshName()
    const onSaveError = vi.fn()
    const store = await open({ dbName: name, onSaveError })
    await replaceSavedDoc(name, fromANewerVersion)

    store.dispatch(saveRecipe('stew'))
    await expect(store.flush()).rejects.toThrow('could not be read')

    expect(onSaveError).toHaveBeenCalledTimes(1)
    await replaceSavedDoc(name, emptyDoc())
  })
})
