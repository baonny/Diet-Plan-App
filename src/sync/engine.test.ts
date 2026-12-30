import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { emptyDoc, parseDoc, putRow } from '../core/doc'
import { mergeDocs, sameRows } from '../core/merge'
import type { Doc, Id, Recipe } from '../core/types'
import { createSync } from './engine'
import {
  RemoteError,
  type Device,
  type Remote,
  type RemoteFailure,
  type SyncMemory,
  type SyncSettings,
} from './ports'

const SETTINGS: SyncSettings = { owner: 'ben', repo: 'dinner-data', token: 'secret-key' }
const START = Date.UTC(2027, 0, 4, 18)
const PHOTO = new Blob(['a photo'], { type: 'image/jpeg' })

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(deepFreeze)
  }
  return value
}

function recipe(id: Id, name: string, updatedAt: number, photoId: Id | null = null): Recipe {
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
    photoId,
  }
}

function fileWith(...recipes: Recipe[]): string {
  return JSON.stringify(recipes.reduce((doc, row) => putRow(doc, 'recipes', row), emptyDoc()))
}

/** What the real repository passes on: the file's JSON, or null when it is not JSON. */
function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/** One in-memory repository, shared by every device of a test. Each save gives it a new sha. */
function fakeRepository() {
  let file: { text: string; sha: string } | null = null
  let saves = 0
  let failing: { failure: RemoteFailure; only: string | undefined } | null = null
  let gate = Promise.resolve()
  let beforeSave: (() => Promise<void>) | null = null
  let underWay = 0
  let mostAtOnce = 0
  const photos = new Map<Id, Blob>()
  const calls: string[] = []

  function put(text: string): string {
    saves += 1
    file = { text, sha: `sha-${saves}` }
    return file.sha
  }

  /** Every call passes through here: it is noted, can be held up and can be made to fail. */
  async function call<T>(name: string, work: () => T | Promise<T>): Promise<T> {
    calls.push(name)
    underWay += 1
    mostAtOnce = Math.max(mostAtOnce, underWay)
    try {
      await gate
      if (failing !== null && (failing.only === undefined || failing.only === name)) {
        throw new RemoteError(failing.failure, 'A failure made up for this test.')
      }
      return await work()
    } finally {
      underWay -= 1
    }
  }

  const remote: Remote = {
    readData: () => call('readData', () => file && { json: jsonOf(file.text), sha: file.sha }),
    writeData: (doc, previousSha) =>
      call('writeData', async () => {
        const interruption = beforeSave
        beforeSave = null
        await interruption?.()
        if ((file?.sha ?? null) !== previousSha) return 'conflict'
        return { sha: put(JSON.stringify(doc)) }
      }),
    readPhoto: (id) => call(`readPhoto ${id}`, () => photos.get(id) ?? null),
    writePhoto: (id, photo) =>
      call(`writePhoto ${id}`, () => {
        photos.set(id, photo)
      }),
  }

  return {
    remote,
    /** Every call made to the repository, in order. */
    calls,
    /** The largest number of calls that were under way at the same moment. */
    mostAtOnce: () => mostAtOnce,
    photos,
    /** Puts a data file in the repository, as if someone else had saved it. */
    put,
    text: () => file?.text ?? null,
    doc(): Doc {
      const parsed = parseDoc(file && jsonOf(file.text))
      if (!parsed.ok) throw new Error('The repository holds no data file this app can read.')
      return parsed.doc
    },
    /** From now on every call fails this way, or only the one named. */
    fail(failure: RemoteFailure, only?: string) {
      failing = { failure, only }
    },
    recover() {
      failing = null
    },
    /** Makes every call wait until the returned function is called. */
    hold(): () => void {
      let release = () => {}
      gate = new Promise((resolve) => {
        release = resolve
      })
      return release
    },
    /** Runs `action` in the middle of the next save: after the data was read, before it lands. */
    beforeNextSave(action: () => Promise<void>) {
      beforeSave = action
    },
  }
}

type Repository = ReturnType<typeof fakeRepository>

/** A device with its data, its photos and what sync remembers, all in memory. */
function fakeDevice(
  repository: Repository,
  {
    checkAccess = async () => {},
    pick = () => repository,
  }: {
    checkAccess?: (settings: SyncSettings) => Promise<void>
    pick?: (settings: SyncSettings) => Repository
  } = {},
) {
  let doc = deepFreeze(emptyDoc())
  let memory: SyncMemory = { settings: null, uploadedPhotoIds: [], lastSyncedAt: null }
  const photos = new Map<Id, Blob>()
  const opened: SyncSettings[] = []

  const device: Device = {
    getDoc: () => doc,
    async mergeIn(remote) {
      doc = deepFreeze(mergeDocs(doc, remote))
      return doc
    },
    listPhotoIds: async () => [...photos.keys()],
    getPhoto: async (id) => photos.get(id),
    async putPhoto(id, photo) {
      photos.set(id, photo)
    },
    loadSyncMemory: async () => memory,
    async saveSyncMemory(next) {
      memory = deepFreeze(next)
    },
  }

  const sync = createSync({
    device,
    openRemote(settings) {
      opened.push(settings)
      return pick(settings).remote
    },
    checkAccess,
    now: () => Date.now(),
  })

  /** Saves a recipe on this device, the way the rest of the app would. */
  function save(row: Recipe): void {
    doc = deepFreeze(putRow(doc, 'recipes', row))
  }

  return {
    sync,
    device,
    photos,
    /** The settings of every cycle so far. */
    opened,
    doc: () => doc,
    memory: () => memory,
    save,
    /** Saves a recipe together with its photo, taken on this device. */
    saveWithPhoto(row: Recipe) {
      if (row.photoId !== null) photos.set(row.photoId, PHOTO)
      save(row)
    },
    /** What an earlier visit left behind. */
    remembers(next: SyncMemory) {
      memory = next
    },
  }
}

function count(repository: Repository, call: string): number {
  return repository.calls.filter((made) => made === call).length
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(START)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('turning sync on and off', () => {
  test('start leaves sync off when no repository was ever connected', async () => {
    const repository = fakeRepository()
    const { sync } = fakeDevice(repository)

    await sync.start()

    expect(sync.getStatus()).toEqual({ state: 'off' })
    expect(sync.getSettings()).toBeNull()
    expect(repository.calls).toEqual([])
  })

  test('start syncs straight away when a repository is remembered', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    phone.remembers({ settings: SETTINGS, uploadedPhotoIds: [], lastSyncedAt: null })

    await phone.sync.start()

    expect(phone.sync.getSettings()).toEqual(SETTINGS)
    expect(phone.opened).toEqual([SETTINGS])
    expect(phone.sync.getStatus()).toEqual({ state: 'synced', at: START })
  })

  test('connect checks the key first and saves nothing when it is refused', async () => {
    const repository = fakeRepository()
    const refused = new RemoteError('auth', 'GitHub did not accept the access key.')
    const phone = fakeDevice(repository, {
      checkAccess: async () => {
        throw refused
      },
    })

    await expect(phone.sync.connect(SETTINGS)).rejects.toBe(refused)

    expect(phone.sync.getSettings()).toBeNull()
    expect(phone.memory().settings).toBeNull()
    expect(phone.sync.getStatus()).toEqual({ state: 'off' })
    expect(repository.calls).toEqual([])
  })

  test('connect trims what was typed, saves it and runs the first sync', async () => {
    const repository = fakeRepository()
    const checked: SyncSettings[] = []
    const phone = fakeDevice(repository, {
      checkAccess: async (settings) => {
        checked.push(settings)
      },
    })

    await phone.sync.connect({ owner: ' ben ', repo: 'dinner-data\n', token: '\tsecret-key ' })

    expect(checked).toEqual([SETTINGS])
    expect(phone.sync.getSettings()).toEqual(SETTINGS)
    expect(phone.memory().settings).toEqual(SETTINGS)
    expect(phone.opened).toEqual([SETTINGS])
    expect(phone.sync.getStatus()).toEqual({ state: 'synced', at: START })
  })

  test('disconnect forgets the repository but keeps the data on the device', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    phone.saveWithPhoto(recipe('stew', 'Beef stew', 5, 'photo-1'))
    await phone.sync.connect(SETTINGS)
    const data = phone.doc()

    await phone.sync.disconnect()

    expect(phone.sync.getStatus()).toEqual({ state: 'off' })
    expect(phone.sync.getSettings()).toBeNull()
    expect(phone.memory()).toEqual({ settings: null, uploadedPhotoIds: [], lastSyncedAt: null })
    expect(phone.doc()).toBe(data)
    expect(phone.photos.get('photo-1')).toBe(PHOTO)
    // The copy in the repository stays too: sync never deletes anything there.
    expect(sameRows(repository.doc(), data)).toBe(true)
    expect(repository.photos.get('photo-1')).toBe(PHOTO)
  })

  test('nothing syncs any more after disconnect', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    await phone.sync.connect(SETTINGS)
    phone.sync.request()
    await phone.sync.disconnect()
    const callsSoFar = repository.calls.length

    phone.sync.request()
    await vi.advanceTimersByTimeAsync(60_000)
    await phone.sync.syncNow()

    expect(repository.calls).toHaveLength(callsSoFar)
    expect(phone.sync.getStatus()).toEqual({ state: 'off' })
  })

  test('a new key for the same repository keeps what sync remembers', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    phone.saveWithPhoto(recipe('stew', 'Beef stew', 5, 'photo-1'))
    await phone.sync.connect(SETTINGS)

    await phone.sync.connect({ ...SETTINGS, token: 'new-key' })

    expect(phone.sync.getSettings()).toEqual({ ...SETTINGS, token: 'new-key' })
    expect(phone.memory().uploadedPhotoIds).toEqual(['photo-1'])
    expect(count(repository, 'writePhoto photo-1')).toBe(1)
  })

  test('connecting to another repository starts with nothing remembered', async () => {
    const first = fakeRepository()
    const second = fakeRepository()
    const phone = fakeDevice(first, {
      pick: (settings) => (settings.repo === 'second' ? second : first),
    })
    phone.saveWithPhoto(recipe('stew', 'Beef stew', 5, 'photo-1'))
    await phone.sync.connect(SETTINGS)

    await phone.sync.connect({ ...SETTINGS, repo: 'second' })

    // The photo is sent again, because the second repository does not have it.
    expect(second.photos.get('photo-1')).toBe(PHOTO)
    expect(sameRows(second.doc(), phone.doc())).toBe(true)
  })
})

describe('one cycle', () => {
  test('the first sync creates the data file', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    phone.save(recipe('stew', 'Beef stew', 5))

    await phone.sync.connect(SETTINGS)

    expect(repository.calls).toEqual(['readData', 'writeData'])
    expect(sameRows(repository.doc(), phone.doc())).toBe(true)
    expect(phone.sync.getStatus()).toEqual({ state: 'synced', at: START })
    expect(phone.memory().lastSyncedAt).toBe(START)
  })

  test('two devices with different rows end up identical after each syncs twice', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    const mac = fakeDevice(repository)
    phone.save(recipe('stew', 'Beef stew', 5))
    mac.save(recipe('curry', 'Tofu curry', 7))

    await phone.sync.connect(SETTINGS)
    await mac.sync.connect(SETTINGS)
    await phone.sync.syncNow()
    await mac.sync.syncNow()

    expect(Object.keys(phone.doc().recipes).sort()).toEqual(['curry', 'stew'])
    expect(sameRows(phone.doc(), mac.doc())).toBe(true)
    expect(sameRows(repository.doc(), mac.doc())).toBe(true)
  })

  test('when another device saves in the middle of a cycle, the cycle starts over and nothing is lost', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    const mac = fakeDevice(repository)
    mac.save(recipe('curry', 'Tofu curry', 7))
    await mac.sync.connect(SETTINGS)
    phone.save(recipe('stew', 'Beef stew', 5))
    // The Mac saves after the phone has read the repository, but before the phone's own save.
    repository.beforeNextSave(async () => {
      mac.save(recipe('tacos', 'Fish tacos', 9))
      await mac.sync.syncNow()
    })

    await phone.sync.connect(SETTINGS)
    await mac.sync.syncNow()

    expect(phone.sync.getStatus()).toEqual({ state: 'synced', at: START })
    expect(Object.keys(repository.doc().recipes).sort()).toEqual(['curry', 'stew', 'tacos'])
    expect(sameRows(phone.doc(), repository.doc())).toBe(true)
    expect(sameRows(mac.doc(), repository.doc())).toBe(true)
  })

  test('a cycle gives up after four rounds when another device saves first every time', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    phone.save(recipe('stew', 'Beef stew', 5))
    let stamp = 100
    const saveFirst = async () => {
      stamp += 1
      repository.put(fileWith(recipe('soup', 'Soup', stamp)))
      repository.beforeNextSave(saveFirst)
    }
    repository.beforeNextSave(saveFirst)

    await phone.sync.connect(SETTINGS)

    expect(phone.sync.getStatus()).toEqual({ state: 'needs-attention', reason: 'server' })
    expect(count(repository, 'readData')).toBe(4)
    expect(count(repository, 'writeData')).toBe(4)
    // What the other device saved is still there, untouched.
    expect(repository.doc().recipes.soup?.updatedAt).toBe(stamp)
  })

  test('nothing is written when there is nothing new', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    const mac = fakeDevice(repository)
    phone.save(recipe('stew', 'Beef stew', 5))
    await phone.sync.connect(SETTINGS)

    await phone.sync.syncNow()
    await mac.sync.connect(SETTINGS)

    expect(count(repository, 'writeData')).toBe(1)
    expect(sameRows(mac.doc(), phone.doc())).toBe(true)
  })

  test('a row whose fields are kept in another order is not something new', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    const { id, updatedAt, deleted, ...rest } = recipe('stew', 'Beef stew', 5)
    phone.save({ ...rest, id, updatedAt, deleted })
    await phone.sync.connect(SETTINGS)

    await phone.sync.syncNow()

    expect(count(repository, 'writeData')).toBe(1)
  })

  test.each([
    { name: 'a file that is not from this app', text: '{"hello":"world"}', reason: 'not-ours' },
    { name: 'a file that is not JSON', text: 'Not JSON at all.', reason: 'not-ours' },
    {
      name: 'a file from a newer version of the app',
      text: JSON.stringify({ ...emptyDoc(), schemaVersion: 2 }),
      reason: 'newer',
    },
    {
      name: 'a damaged file',
      text: JSON.stringify({ ...emptyDoc(), recipes: { stew: { id: 'stew' } } }),
      reason: 'invalid',
    },
  ])('$name is never written over', async ({ text, reason }) => {
    const repository = fakeRepository()
    repository.put(text)
    const phone = fakeDevice(repository)
    phone.saveWithPhoto(recipe('stew', 'Beef stew', 5, 'photo-1'))
    const data = phone.doc()

    await phone.sync.connect(SETTINGS)

    expect(phone.sync.getStatus()).toEqual({ state: 'needs-attention', reason })
    expect(repository.calls).toEqual(['readData'])
    expect(repository.text()).toBe(text)
    expect(phone.doc()).toBe(data)
  })

  test('data this app itself could not read back is never uploaded', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    phone.save({ ...recipe('stew', 'Beef stew', 5), name: '' })

    await phone.sync.connect(SETTINGS)

    expect(phone.sync.getStatus()).toEqual({ state: 'needs-attention', reason: 'invalid' })
    expect(repository.calls).toEqual(['readData'])
  })

  test('being offline shows as offline, and a later cycle recovers', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    phone.save(recipe('stew', 'Beef stew', 5))
    repository.fail('offline')

    await phone.sync.connect(SETTINGS)
    expect(phone.sync.getStatus()).toEqual({ state: 'offline' })
    expect(phone.memory().lastSyncedAt).toBeNull()

    repository.recover()
    await phone.sync.syncNow()
    expect(phone.sync.getStatus()).toEqual({ state: 'synced', at: START })
    expect(sameRows(repository.doc(), phone.doc())).toBe(true)
  })

  const FAILURES: RemoteFailure[] = ['auth', 'not-found', 'rate-limit', 'server']

  test.each(FAILURES)('a failure of the kind "%s" needs attention', async (failure) => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    repository.fail(failure)

    await phone.sync.connect(SETTINGS)

    expect(phone.sync.getStatus()).toEqual({ state: 'needs-attention', reason: failure })
  })

  test('a failure on the device itself is logged and ends the cycle, instead of leaving it on "syncing"', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    const broken = new Error('The storage of this device is broken.')
    phone.device.listPhotoIds = async () => {
      throw broken
    }
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

    await phone.sync.connect(SETTINGS)

    expect(phone.sync.getStatus()).toEqual({ state: 'needs-attention', reason: 'server' })
    expect(logged).toHaveBeenCalledWith('Dinner Plan could not sync.', broken)
  })
})

describe('photos', () => {
  test('travel from one device to the other', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    const mac = fakeDevice(repository)
    phone.saveWithPhoto(recipe('stew', 'Beef stew', 5, 'photo-1'))

    await phone.sync.connect(SETTINGS)
    await mac.sync.connect(SETTINGS)

    expect(mac.photos.get('photo-1')).toBe(PHOTO)
    expect(phone.memory().uploadedPhotoIds).toEqual(['photo-1'])
    expect(mac.memory().uploadedPhotoIds).toEqual(['photo-1'])
  })

  test('go up after the data that points at them, and only once', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    phone.saveWithPhoto(recipe('stew', 'Beef stew', 5, 'photo-1'))

    await phone.sync.connect(SETTINGS)
    await phone.sync.syncNow()

    expect(repository.calls).toEqual(['readData', 'writeData', 'writePhoto photo-1', 'readData'])
  })

  test('are sent and fetched one at a time, never side by side', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    phone.saveWithPhoto(recipe('stew', 'Beef stew', 5, 'photo-1'))
    phone.saveWithPhoto(recipe('curry', 'Tofu curry', 7, 'photo-2'))
    repository.put(
      fileWith(recipe('tacos', 'Fish tacos', 9, 'photo-3'), recipe('soup', 'Soup', 9, 'photo-4')),
    )
    repository.photos.set('photo-3', PHOTO)
    repository.photos.set('photo-4', PHOTO)

    await phone.sync.connect(SETTINGS)

    expect(repository.calls).toEqual([
      'readData',
      'writeData',
      'writePhoto photo-1',
      'writePhoto photo-2',
      'readPhoto photo-3',
      'readPhoto photo-4',
    ])
    expect(repository.mostAtOnce()).toBe(1)
    expect([...phone.photos.keys()]).toEqual(['photo-1', 'photo-2', 'photo-3', 'photo-4'])
  })

  test('that are not in the repository yet are fetched by a later cycle', async () => {
    const repository = fakeRepository()
    const mac = fakeDevice(repository)
    // The phone has sent the recipe, but not its photo yet.
    repository.put(fileWith(recipe('stew', 'Beef stew', 5, 'photo-1')))

    await mac.sync.connect(SETTINGS)
    expect(mac.sync.getStatus()).toEqual({ state: 'synced', at: START })
    expect(mac.photos.has('photo-1')).toBe(false)
    expect(mac.memory().uploadedPhotoIds).toEqual([])

    repository.photos.set('photo-1', PHOTO)
    await mac.sync.syncNow()
    expect(mac.photos.get('photo-1')).toBe(PHOTO)
  })

  test('are each remembered as soon as they are sent, so a failure does not send them twice', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    phone.saveWithPhoto(recipe('stew', 'Beef stew', 5, 'photo-1'))
    phone.saveWithPhoto(recipe('curry', 'Tofu curry', 7, 'photo-2'))
    repository.fail('offline', 'writePhoto photo-2')

    await phone.sync.connect(SETTINGS)
    expect(phone.sync.getStatus()).toEqual({ state: 'offline' })
    expect(phone.memory().uploadedPhotoIds).toEqual(['photo-1'])

    repository.recover()
    await phone.sync.syncNow()
    expect(count(repository, 'writePhoto photo-1')).toBe(1)
    expect([...repository.photos.keys()]).toEqual(['photo-1', 'photo-2'])
  })

  test('of removed recipes are neither sent nor fetched', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    const mac = fakeDevice(repository)
    phone.saveWithPhoto({ ...recipe('stew', 'Beef stew', 5, 'photo-1'), deleted: true })

    await phone.sync.connect(SETTINGS)
    repository.photos.set('photo-1', PHOTO)
    await mac.sync.connect(SETTINGS)

    expect(repository.calls).toEqual(['readData', 'writeData', 'readData'])
    expect(mac.photos.size).toBe(0)
  })
})

describe('when cycles run', () => {
  /** Lets everything that is waiting on a promise run, without moving the clock. */
  const settle = () => vi.advanceTimersByTimeAsync(0)

  async function connected() {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    await phone.sync.connect(SETTINGS)
    repository.calls.length = 0
    return { repository, phone }
  }

  test('request does nothing while sync is off', async () => {
    const repository = fakeRepository()
    const { sync } = fakeDevice(repository)

    sync.request()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(60_000)

    expect(repository.calls).toEqual([])
    expect(sync.getStatus()).toEqual({ state: 'off' })
  })

  test('after a quiet spell, requests close together start one cycle a second after the last of them', async () => {
    const { repository, phone } = await connected()
    await vi.advanceTimersByTimeAsync(60_000)

    phone.sync.request()
    await vi.advanceTimersByTimeAsync(500)
    phone.sync.request()
    await vi.advanceTimersByTimeAsync(999)
    expect(repository.calls).toEqual([])

    await vi.advanceTimersByTimeAsync(1)
    expect(repository.calls).toEqual(['readData'])
    await vi.advanceTimersByTimeAsync(60_000)
    expect(repository.calls).toEqual(['readData'])
  })

  test('a cycle never starts less than 20 seconds after the previous one started', async () => {
    const { repository, phone } = await connected()

    phone.sync.request()
    await vi.advanceTimersByTimeAsync(19_999)
    expect(repository.calls).toEqual([])

    await vi.advanceTimersByTimeAsync(1)
    expect(repository.calls).toEqual(['readData'])
    expect(phone.sync.getStatus()).toEqual({ state: 'synced', at: START + 20_000 })
  })

  test('a cycle takes the requests made before it with it', async () => {
    const { repository, phone } = await connected()
    await vi.advanceTimersByTimeAsync(60_000)

    phone.sync.request()
    await phone.sync.syncNow()
    await vi.advanceTimersByTimeAsync(60_000)

    expect(repository.calls).toEqual(['readData'])
  })

  test('syncNow while a cycle runs waits for it and then runs one more', async () => {
    const { repository, phone } = await connected()
    phone.save(recipe('stew', 'Beef stew', 5))
    const release = repository.hold()

    const first = phone.sync.syncNow()
    await settle()
    expect(phone.sync.getStatus()).toEqual({ state: 'syncing' })
    const second = phone.sync.syncNow()
    const third = phone.sync.syncNow()
    release()
    await Promise.all([first, second, third])

    // Two cycles, one after the other. The second and third call share the "one more".
    expect(repository.calls).toEqual(['readData', 'writeData', 'readData'])
    expect(phone.sync.getStatus()).toEqual({ state: 'synced', at: START })
  })

  test('a step that fails on the device does not stop the syncs after it', async () => {
    const { repository, phone } = await connected()
    const save = phone.device.saveSyncMemory
    phone.device.saveSyncMemory = async () => {
      throw new Error('The storage of this device is broken.')
    }

    await expect(phone.sync.disconnect()).rejects.toThrow('storage of this device')
    phone.device.saveSyncMemory = save
    await phone.sync.syncNow()

    // Nothing was forgotten, because forgetting could not be saved. Sync carries on.
    expect(phone.sync.getSettings()).toEqual(SETTINGS)
    expect(repository.calls).toEqual(['readData'])
    expect(phone.sync.getStatus()).toEqual({ state: 'synced', at: START })
  })

  test('a change made on the device during a cycle reaches the repository in the next cycle', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    phone.save(recipe('stew', 'Beef stew', 5))
    repository.beforeNextSave(async () => {
      phone.save(recipe('curry', 'Tofu curry', 7))
      phone.sync.request()
    })

    await phone.sync.connect(SETTINGS)
    expect(Object.keys(repository.doc().recipes)).toEqual(['stew'])
    expect(Object.keys(phone.doc().recipes).sort()).toEqual(['curry', 'stew'])

    await vi.advanceTimersByTimeAsync(20_000)
    expect(Object.keys(repository.doc().recipes).sort()).toEqual(['curry', 'stew'])
  })
})

describe('after a failure', () => {
  test('a hiccup is tried again without anyone asking, a little later each time', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    phone.save(recipe('stew', 'Beef stew', 5))
    repository.fail('server')

    await phone.sync.connect(SETTINGS)
    expect(count(repository, 'readData')).toBe(1)

    await vi.advanceTimersByTimeAsync(29_999)
    expect(count(repository, 'readData')).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(count(repository, 'readData')).toBe(2)

    await vi.advanceTimersByTimeAsync(59_999)
    expect(count(repository, 'readData')).toBe(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(count(repository, 'readData')).toBe(3)

    repository.recover()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(phone.sync.getStatus().state).toBe('synced')
    expect(sameRows(repository.doc(), phone.doc())).toBe(true)

    // Once it has worked, nothing more is booked.
    const calls = repository.calls.length
    await vi.advanceTimersByTimeAsync(3_600_000)
    expect(repository.calls).toHaveLength(calls)
  })

  test('being offline is tried again the same way', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    repository.fail('offline')

    await phone.sync.connect(SETTINGS)
    repository.recover()
    await vi.advanceTimersByTimeAsync(30_000)

    expect(phone.sync.getStatus().state).toBe('synced')
  })

  test('a problem only the user can fix is not tried again', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    repository.fail('auth')

    await phone.sync.connect(SETTINGS)
    await vi.advanceTimersByTimeAsync(3_600_000)

    expect(count(repository, 'readData')).toBe(1)
    expect(phone.sync.getStatus()).toEqual({ state: 'needs-attention', reason: 'auth' })
  })

  test('a change made while waiting to retry is sent sooner than the retry', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    repository.fail('server')
    await phone.sync.connect(SETTINGS)
    await vi.advanceTimersByTimeAsync(30_000)
    // The second failure booked a retry a minute away.
    expect(count(repository, 'readData')).toBe(2)

    repository.recover()
    phone.save(recipe('stew', 'Beef stew', 5))
    phone.sync.request()
    await vi.advanceTimersByTimeAsync(20_000)

    expect(phone.sync.getStatus().state).toBe('synced')
    expect(Object.keys(repository.doc().recipes)).toEqual(['stew'])
  })

  test('turning sync off cancels the retry', async () => {
    const repository = fakeRepository()
    const phone = fakeDevice(repository)
    repository.fail('server')
    await phone.sync.connect(SETTINGS)

    await phone.sync.disconnect()
    await vi.advanceTimersByTimeAsync(3_600_000)

    expect(count(repository, 'readData')).toBe(1)
    expect(phone.sync.getStatus()).toEqual({ state: 'off' })
  })
})

describe('the status', () => {
  test('is announced to subscribers at every change, until they unsubscribe', async () => {
    const repository = fakeRepository()
    const { sync } = fakeDevice(repository)
    const seen: string[] = []
    const unsubscribe = sync.subscribe(() => seen.push(sync.getStatus().state))

    await sync.connect(SETTINGS)
    expect(seen).toEqual(['syncing', 'synced'])
    await sync.disconnect()
    expect(seen).toEqual(['syncing', 'synced', 'off'])

    unsubscribe()
    await sync.connect(SETTINGS)
    expect(seen).toEqual(['syncing', 'synced', 'off'])
  })

  test('stays the very same object while nothing changes', async () => {
    const repository = fakeRepository()
    const { sync } = fakeDevice(repository)
    await sync.connect(SETTINGS)

    expect(sync.getStatus()).toBe(sync.getStatus())
  })
})
