import * as v from 'valibot'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { emptyDoc, putRow } from '../core/doc'
import { mergeDocs, sameRows } from '../core/merge'
import { removeRecipe, removeRecipeForGood } from '../core/recipes'
import type { Doc, Id } from '../core/types'
import { createSync } from './engine'
import { checkAccess, createGitHubRemote } from './github'
import {
  RemoteError,
  type Device,
  type RemoteFailure,
  type SyncMemory,
  type SyncSettings,
} from './ports'

const SETTINGS: SyncSettings = { owner: 'ben', repo: 'dinner-data', token: 'secret-key' }
const REPOSITORY = '/repos/ben/dinner-data'
const JSON_ANSWER = 'application/vnd.github+json'
const RAW_ANSWER = 'application/vnd.github.raw+json'
const ONE_MB = 1024 * 1024
const PHOTO_BYTES = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0)
const PHOTO = new Blob([PHOTO_BYTES], { type: 'image/jpeg' })

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(deepFreeze)
  }
  return value
}

function docWith(recipeName: string, photoId: Id | null = null): Doc {
  return putRow(emptyDoc(), 'recipes', {
    id: 'pho',
    updatedAt: 5,
    deleted: false,
    name: recipeName,
    mainProteinId: 'beef',
    otherProteinIds: [],
    ingredients: [{ name: 'Bánh phở', amount: '200 g' }],
    steps: ['Simmer the broth 🍲'],
    link: null,
    photoId,
  })
}

function toBase64(bytes: Uint8Array): string {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
}

function fromBase64(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}

async function bytesOf(blob: Blob | null): Promise<Uint8Array | undefined> {
  return blob === null ? undefined : new Uint8Array(await blob.arrayBuffer())
}

/** For big files: a failed toEqual would spend minutes printing every byte. */
function sameBytes(a: Uint8Array | undefined, b: Uint8Array): boolean {
  return a !== undefined && a.length === b.length && a.every((byte, index) => byte === b[index])
}

function answer(status: number, headers: Record<string, string> = {}): Response {
  return Response.json({ message: 'An answer made up for this test.' }, { status, headers })
}

interface Call {
  method: string
  path: string
  headers: Headers
  cache: RequestCache | undefined
}

const PutBody = v.object({ message: v.string(), content: v.string(), sha: v.optional(v.string()) })
const DeleteBody = v.object({ message: v.string(), sha: v.string() })

/**
 * An in-memory stand-in for the part of GitHub that sync talks to: the files of one repository.
 * It answers the way GitHub does, and every save gives the file a new sha.
 */
function fakeGitHub() {
  const files = new Map<string, { bytes: Uint8Array<ArrayBuffer>; sha: string }>()
  const calls: Call[] = []
  const scripted: Array<() => Response> = []
  let saves = 0

  function save(path: string, bytes: Uint8Array<ArrayBuffer>): string {
    saves += 1
    files.set(path, { bytes, sha: `sha-${saves}` })
    return `sha-${saves}`
  }

  function get(path: string, accept: string | null): Response {
    const file = files.get(path)
    if (file === undefined) return answer(404)
    if (accept === RAW_ANSWER) return new Response(file.bytes)
    // Like GitHub: the content comes cut into lines, and is left out above 1 MB.
    const small = file.bytes.length <= ONE_MB
    return Response.json({
      sha: file.sha,
      size: file.bytes.length,
      content: small ? toBase64(file.bytes).replace(/.{60}/g, '$&\n') : '',
      encoding: small ? 'base64' : 'none',
    })
  }

  function put(path: string, body: v.InferOutput<typeof PutBody>): Response {
    const current = files.get(path)
    if (current !== undefined && body.sha === undefined) return answer(422)
    if (current?.sha !== body.sha) return answer(409)
    const sha = save(path, fromBase64(body.content))
    return Response.json({ content: { sha } }, { status: current === undefined ? 201 : 200 })
  }

  function remove(path: string, body: v.InferOutput<typeof DeleteBody>): Response {
    const current = files.get(path)
    if (current === undefined) return answer(404)
    if (current.sha !== body.sha) return answer(409)
    files.delete(path)
    return Response.json({ content: null })
  }

  const fetchFn: typeof fetch = async (input, init = {}) => {
    const { pathname } = new URL(String(input))
    const headers = new Headers(init.headers)
    const method = init.method ?? 'GET'
    calls.push({ method, path: pathname, headers, cache: init.cache })

    const next = scripted.shift()
    if (next !== undefined) return next()
    if (headers.get('Authorization') !== `Bearer ${SETTINGS.token}`) return answer(401)
    if (pathname === REPOSITORY) {
      return Response.json({
        full_name: 'ben/dinner-data',
        private: true,
        permissions: { push: true },
      })
    }
    if (!pathname.startsWith(`${REPOSITORY}/contents/`)) return answer(404)
    const path = decodeURIComponent(pathname.slice(`${REPOSITORY}/contents/`.length))
    if (method === 'PUT') return put(path, v.parse(PutBody, JSON.parse(String(init.body))))
    if (method === 'DELETE') return remove(path, v.parse(DeleteBody, JSON.parse(String(init.body))))
    return get(path, headers.get('Accept'))
  }

  return {
    fetchFn,
    calls,
    /** Puts a file in the repository, as if someone else had saved it. */
    save: (path: string, text: string) => save(path, new TextEncoder().encode(text)),
    bytes: (path: string) => files.get(path)?.bytes,
    text: (path: string) => new TextDecoder().decode(files.get(path)?.bytes),
    /** Makes the next call get this answer instead of the usual one. */
    answerNext(next: () => Response) {
      scripted.push(next)
    },
    sent: (method: string) => calls.filter((call) => call.method === method),
  }
}

function setUp() {
  const github = fakeGitHub()
  return { github, remote: createGitHubRemote(SETTINGS, github.fetchFn) }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the data file', () => {
  test('reads as nothing while the repository has no data file', async () => {
    const { remote } = setUp()
    expect(await remote.readData()).toBeNull()
  })

  test('makes the round trip, also with letters and signs from outside plain English', async () => {
    const { github, remote } = setUp()
    const doc = deepFreeze(docWith('Phở bò 🍜'))

    expect(await remote.writeData(doc, null)).toEqual({ sha: 'sha-1' })
    expect(await remote.readData()).toEqual({ json: doc, sha: 'sha-1' })
    // The file itself is indented JSON, so its history on GitHub is readable.
    expect(github.text('data.json')).toBe(JSON.stringify(doc, null, 2))
  })

  test('is replaced when the write names the version it read', async () => {
    const { remote } = setUp()
    await remote.writeData(docWith('Phở bò'), null)

    expect(await remote.writeData(docWith('Phở gà'), 'sha-1')).toEqual({ sha: 'sha-2' })
    expect(await remote.readData()).toEqual({ json: docWith('Phở gà'), sha: 'sha-2' })
  })

  test('is not replaced when another device saved since it was read', async () => {
    const { github, remote } = setUp()
    await remote.writeData(docWith('Phở bò'), null)
    github.save('data.json', 'saved by another device')

    expect(await remote.writeData(docWith('Phở gà'), 'sha-1')).toBe('conflict')
    expect(github.text('data.json')).toBe('saved by another device')
  })

  test('is not replaced when it appeared after the repository was read as empty', async () => {
    const { github, remote } = setUp()
    github.save('data.json', 'saved by another device')

    expect(await remote.writeData(docWith('Phở bò'), null)).toBe('conflict')
    expect(github.text('data.json')).toBe('saved by another device')
  })

  test('is fetched with a second call when it is larger than 1 MB', async () => {
    const { github, remote } = setUp()
    const doc = docWith('Phở '.repeat(250_000))
    await remote.writeData(doc, null)
    expect(github.bytes('data.json')?.length).toBeGreaterThan(ONE_MB)

    const read = await remote.readData()

    expect(read?.sha).toBe('sha-1')
    expect(JSON.stringify(read?.json) === JSON.stringify(doc)).toBe(true)
    expect(github.sent('GET').map((call) => call.headers.get('Accept'))).toEqual([
      JSON_ANSWER,
      RAW_ANSWER,
    ])
  })

  test('is passed on as null when it is not JSON, for the engine to refuse', async () => {
    const { github, remote } = setUp()
    github.save('data.json', 'Not JSON at all.')

    expect(await remote.readData()).toEqual({ json: null, sha: 'sha-1' })
  })
})

describe('photos', () => {
  test('make the round trip byte for byte', async () => {
    const { github, remote } = setUp()
    // Every possible byte, and more of them than the encoder takes in one go.
    const bytes = Uint8Array.from({ length: 100_000 }, (_, index) => index % 256)

    await remote.writePhoto('photo-1', new Blob([bytes]))
    const photo = await remote.readPhoto('photo-1')

    expect(sameBytes(github.bytes('photos/photo-1.jpg'), bytes)).toBe(true)
    expect(photo?.type).toBe('image/jpeg')
    expect(sameBytes(await bytesOf(photo), bytes)).toBe(true)
  })

  test('read as nothing while the photo is not in the repository', async () => {
    const { remote } = setUp()
    expect(await remote.readPhoto('photo-1')).toBeNull()
  })

  test('can be uploaded again without harm when already there', async () => {
    const { github, remote } = setUp()
    await remote.writePhoto('photo-1', PHOTO)

    await expect(remote.writePhoto('photo-1', PHOTO)).resolves.toBeUndefined()
    expect(github.sent('PUT')).toHaveLength(2)
    expect(await bytesOf(await remote.readPhoto('photo-1'))).toEqual(PHOTO_BYTES)
  })

  test('wait a moment and try once more when the upload collides with another write', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { github, remote } = setUp()
    github.answerNext(() => answer(409))

    const upload = remote.writePhoto('photo-1', PHOTO)
    await vi.waitUntil(() => vi.getTimerCount() === 1)
    expect(github.sent('PUT')).toHaveLength(1)

    await vi.runAllTimersAsync()
    await upload
    expect(github.sent('PUT')).toHaveLength(2)
    expect(github.bytes('photos/photo-1.jpg')).toEqual(PHOTO_BYTES)
  })

  test('fail as a problem at GitHub when the upload collides twice', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { github, remote } = setUp()
    github.answerNext(() => answer(409))
    github.answerNext(() => answer(409))

    const failed = expect(remote.writePhoto('photo-1', PHOTO)).rejects.toMatchObject({
      failure: 'server',
    })
    await vi.waitUntil(() => vi.getTimerCount() === 1)
    await vi.runAllTimersAsync()
    await failed
    expect(github.sent('PUT')).toHaveLength(2)
  })

  test('can be taken out of the repository, leaving the other files alone', async () => {
    const { github, remote } = setUp()
    await remote.writeData(docWith('Phở'), null)
    await remote.writePhoto('photo-1', PHOTO)
    await remote.writePhoto('photo-2', PHOTO)

    await remote.deletePhoto('photo-1')

    expect(await remote.readPhoto('photo-1')).toBeNull()
    expect(github.bytes('photos/photo-2.jpg')).toEqual(PHOTO_BYTES)
    expect((await remote.readData())?.json).toEqual(docWith('Phở'))
  })

  test('are taken out when they are larger than 1 MB too', async () => {
    const { github, remote } = setUp()
    await remote.writePhoto('photo-1', new Blob([new Uint8Array(ONE_MB + 1)]))

    await remote.deletePhoto('photo-1')

    expect(github.bytes('photos/photo-1.jpg')).toBeUndefined()
  })

  test('taking out one that is not there changes nothing and is fine', async () => {
    const { github, remote } = setUp()

    await expect(remote.deletePhoto('photo-1')).resolves.toBeUndefined()
    expect(github.sent('DELETE')).toHaveLength(0)
  })

  test('taking out one that another device took out at the same moment is fine', async () => {
    const { github, remote } = setUp()
    await remote.writePhoto('photo-1', PHOTO)
    // The photo is still there when it is looked up, and gone when the removal arrives.
    github.answerNext(() => Response.json({ sha: 'sha-1' }))
    github.answerNext(() => answer(404))

    await expect(remote.deletePhoto('photo-1')).resolves.toBeUndefined()
  })

  test('taking one out waits a moment and tries once more when it collides with another write', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { github, remote } = setUp()
    await remote.writePhoto('photo-1', PHOTO)
    github.answerNext(() => Response.json({ sha: 'sha-1' }))
    github.answerNext(() => answer(409))

    const removal = remote.deletePhoto('photo-1')
    await vi.waitUntil(() => vi.getTimerCount() === 1)
    expect(github.sent('DELETE')).toHaveLength(1)

    await vi.runAllTimersAsync()
    await removal
    expect(github.sent('DELETE')).toHaveLength(2)
    expect(github.bytes('photos/photo-1.jpg')).toBeUndefined()
  })

  test('taking one out fails when GitHub refuses it', async () => {
    const { github, remote } = setUp()
    await remote.writePhoto('photo-1', PHOTO)
    github.answerNext(() => Response.json({ sha: 'sha-1' }))
    github.answerNext(() => answer(500))

    await expect(remote.deletePhoto('photo-1')).rejects.toMatchObject({ failure: 'server' })
    expect(github.bytes('photos/photo-1.jpg')).toEqual(PHOTO_BYTES)
  })
})

describe('failures', () => {
  const FAILURES: Array<{ name: string; failure: RemoteFailure; next: () => Response }> = [
    { name: 'a key GitHub does not know (401)', failure: 'auth', next: () => answer(401) },
    { name: 'a key that may not do this (403)', failure: 'auth', next: () => answer(403) },
    {
      name: 'a used-up allowance (403 with x-ratelimit-remaining: 0)',
      failure: 'rate-limit',
      next: () => answer(403, { 'x-ratelimit-remaining': '0' }),
    },
    {
      name: 'being told to wait (403 with retry-after)',
      failure: 'rate-limit',
      next: () => answer(403, { 'retry-after': '60' }),
    },
    { name: 'too many requests (429)', failure: 'rate-limit', next: () => answer(429) },
    { name: 'a fault at GitHub (500)', failure: 'server', next: () => answer(500) },
    { name: 'GitHub being down (503)', failure: 'server', next: () => answer(503) },
    {
      name: 'no connection (fetch rejects)',
      failure: 'offline',
      next: () => {
        throw new TypeError('Failed to fetch')
      },
    },
  ]

  test.each(FAILURES)('$name fails every kind of call as "$failure"', async ({ failure, next }) => {
    const { github, remote } = setUp()
    const calls = [
      () => remote.readData(),
      () => remote.writeData(emptyDoc(), null),
      () => remote.readPhoto('photo-1'),
      () => remote.writePhoto('photo-1', PHOTO),
      () => remote.deletePhoto('photo-1'),
      () => checkAccess(SETTINGS, github.fetchFn),
    ]

    for (const call of calls) {
      github.answerNext(next)
      const error = await call().then(
        () => null,
        (caught: unknown) => caught,
      )
      expect(error).toBeInstanceOf(RemoteError)
      expect(error).toMatchObject({ failure })
    }
    expect(github.calls).toHaveLength(calls.length)
  })

  test('a repository that is not there reads as empty and cannot be written to', async () => {
    const github = fakeGitHub()
    const remote = createGitHubRemote({ ...SETTINGS, repo: 'nowhere' }, github.fetchFn)

    expect(await remote.readData()).toBeNull()
    expect(await remote.readPhoto('photo-1')).toBeNull()
    await expect(remote.writeData(emptyDoc(), null)).rejects.toMatchObject({
      failure: 'not-found',
    })
    await expect(remote.writePhoto('photo-1', PHOTO)).rejects.toMatchObject({
      failure: 'not-found',
    })
  })

  test('a connection that drops while an answer is downloading counts as offline', async () => {
    const { github, remote } = setUp()
    const broken = new ReadableStream({
      start(controller) {
        controller.error(new TypeError('terminated'))
      },
    })
    github.answerNext(() => new Response(broken))

    await expect(remote.readPhoto('photo-1')).rejects.toMatchObject({ failure: 'offline' })
  })

  test('an answer without the parts sync relies on counts as a fault at GitHub', async () => {
    const { github, remote } = setUp()

    github.answerNext(() => Response.json({ unexpected: true }))
    await expect(remote.readData()).rejects.toMatchObject({ failure: 'server' })

    github.answerNext(() => new Response('<html>Not what was asked for</html>'))
    await expect(remote.writeData(emptyDoc(), null)).rejects.toMatchObject({ failure: 'server' })
  })

  test('a call that GitHub never answers is given up after 30 seconds and counts as offline', async () => {
    const limit = new AbortController()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal)
    // Like the real fetch: it only ends when its signal says to give up.
    const neverAnswers: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('Gave up.')))
      })
    const reading = createGitHubRemote(SETTINGS, neverAnswers).readData()

    limit.abort()

    await expect(reading).rejects.toMatchObject({ failure: 'offline' })
    expect(timeout).toHaveBeenCalledWith(30_000)
  })

  test('a key with characters that cannot be sent is a wrong key, not a lost connection', async () => {
    const github = fakeGitHub()
    const remote = createGitHubRemote({ ...SETTINGS, token: 'secret…key' }, github.fetchFn)

    await expect(remote.readData()).rejects.toMatchObject({ failure: 'auth' })
    await expect(
      checkAccess({ ...SETTINGS, token: 'two words' }, github.fetchFn),
    ).rejects.toMatchObject({ failure: 'auth' })
    expect(github.calls).toEqual([])
  })
})

describe('every call', () => {
  test('is sent uncached, with the key, the answer format and the API version', async () => {
    const { github, remote } = setUp()

    await checkAccess(SETTINGS, github.fetchFn)
    await remote.readData()
    await remote.writeData(docWith('Phở '.repeat(250_000)), null)
    await remote.readData()
    await remote.writePhoto('photo-1', PHOTO)
    await remote.readPhoto('photo-1')
    await remote.deletePhoto('photo-1')

    expect(github.calls.map((call) => `${call.method} ${call.path}`)).toEqual([
      `GET ${REPOSITORY}`,
      `GET ${REPOSITORY}/contents/data.json`,
      `PUT ${REPOSITORY}/contents/data.json`,
      `GET ${REPOSITORY}/contents/data.json`,
      `GET ${REPOSITORY}/contents/data.json`,
      `PUT ${REPOSITORY}/contents/photos/photo-1.jpg`,
      `GET ${REPOSITORY}/contents/photos/photo-1.jpg`,
      `GET ${REPOSITORY}/contents/photos/photo-1.jpg`,
      `DELETE ${REPOSITORY}/contents/photos/photo-1.jpg`,
    ])
    for (const { method, headers, cache } of github.calls) {
      expect(cache).toBe('no-store')
      expect(headers.get('Authorization')).toBe('Bearer secret-key')
      expect(headers.get('X-GitHub-Api-Version')).toBe('2026-03-10')
      expect([JSON_ANSWER, RAW_ANSWER]).toContain(headers.get('Accept'))
      expect(headers.get('Content-Type')).toBe(method === 'GET' ? null : 'application/json')
      // A browser may not send these three to GitHub.
      expect(headers.has('Cache-Control')).toBe(false)
      expect(headers.has('Pragma')).toBe(false)
      expect(headers.has('User-Agent')).toBe(false)
    }
  })

  test('keeps odd characters in a name or an id from changing where it goes', async () => {
    const github = fakeGitHub()
    const remote = createGitHubRemote({ ...SETTINGS, owner: 'ben/..', repo: 'a?b' }, github.fetchFn)

    await remote.readPhoto('../data')

    expect(github.calls.map((call) => call.path)).toEqual([
      '/repos/ben%2F../a%3Fb/contents/photos/..%2Fdata.jpg',
    ])
  })
})

describe('checkAccess', () => {
  test('passes when the key can save into a private repository', async () => {
    const github = fakeGitHub()
    await expect(checkAccess(SETTINGS, github.fetchFn)).resolves.toBeUndefined()
  })

  test('refuses a public repository, where anyone could read the data', async () => {
    const github = fakeGitHub()
    github.answerNext(() => Response.json({ private: false, permissions: { push: true } }))
    const error = await checkAccess(SETTINGS, github.fetchFn).catch((caught: unknown) => caught)

    expect(error).toMatchObject({
      failure: 'not-private',
      message: expect.stringContaining('repository is public'),
    })
  })

  test('refuses a key that may read the repository but not save to it', async () => {
    const github = fakeGitHub()
    github.answerNext(() => Response.json({ private: true, permissions: { push: false } }))
    const error = await checkAccess(SETTINGS, github.fetchFn).catch((caught: unknown) => caught)

    expect(error).toMatchObject({
      failure: 'auth',
      message: expect.stringContaining('not save to it'),
    })
  })

  test('says in plain words that the repository was not found', async () => {
    const github = fakeGitHub()
    const error = await checkAccess({ ...SETTINGS, repo: 'dinner-dta' }, github.fetchFn).catch(
      (caught: unknown) => caught,
    )

    expect(error).toBeInstanceOf(RemoteError)
    expect(error).toMatchObject({
      failure: 'not-found',
      message: expect.stringContaining('could not find that repository'),
    })
  })

  test('says in plain words that the key was not accepted', async () => {
    const github = fakeGitHub()
    const error = await checkAccess({ ...SETTINGS, token: 'wrong-key' }, github.fetchFn).catch(
      (caught: unknown) => caught,
    )

    expect(error).toBeInstanceOf(RemoteError)
    expect(error).toMatchObject({
      failure: 'auth',
      message: expect.stringContaining('did not accept the access key'),
    })
  })
})

describe('with the sync engine', () => {
  /** A device that keeps everything in memory and syncs through the fake GitHub. */
  function fakeDevice(github: ReturnType<typeof fakeGitHub>, doc: Doc) {
    let memory: SyncMemory = { settings: null, uploadedPhotoIds: [], lastSyncedAt: null }
    const photos = new Map<Id, Blob>()

    const device: Device = {
      getDoc: () => doc,
      async mergeIn(remote) {
        doc = mergeDocs(doc, remote)
        return doc
      },
      listPhotoIds: async () => [...photos.keys()],
      getPhoto: async (id) => photos.get(id),
      async putPhoto(id, photo) {
        photos.set(id, photo)
      },
      loadSyncMemory: async () => memory,
      async saveSyncMemory(next) {
        memory = next
      },
    }

    const sync = createSync({
      device,
      openRemote: (settings) => createGitHubRemote(settings, github.fetchFn),
      checkAccess: (settings) => checkAccess(settings, github.fetchFn),
      now: Date.now,
      exclusive: (job) => job(),
    })

    return { sync, photos, doc: () => doc, mergeIn: device.mergeIn }
  }

  test('two devices end up with the same data and photos through one repository', async () => {
    const github = fakeGitHub()
    const phone = fakeDevice(github, docWith('Phở bò 🍜', 'photo-1'))
    phone.photos.set('photo-1', PHOTO)
    const eggs = { id: 'eggs', updatedAt: 7, deleted: false, name: 'Eggs' }
    const mac = fakeDevice(github, putRow(emptyDoc(), 'proteins', eggs))

    await phone.sync.connect(SETTINGS)
    await mac.sync.connect(SETTINGS)
    await phone.sync.syncNow()

    expect(phone.sync.getStatus().state).toBe('synced')
    expect(mac.sync.getStatus().state).toBe('synced')
    expect(sameRows(phone.doc(), mac.doc())).toBe(true)
    expect(mac.doc().recipes.pho?.name).toBe('Phở bò 🍜')
    expect(phone.doc().proteins.eggs).toEqual(eggs)
    expect(await bytesOf(mac.photos.get('photo-1') ?? null)).toEqual(PHOTO_BYTES)
    expect(
      github.calls.map((call) => `${call.method} ${call.path.slice(REPOSITORY.length) || '/'}`),
    ).toEqual([
      // The phone connects: the key is checked. Then its first sync, which like every sync
      // starts by checking the repository. It is empty, so the data goes up, then the photo.
      'GET /',
      'GET /',
      'GET /contents/data.json',
      'PUT /contents/data.json',
      'PUT /contents/photos/photo-1.jpg',
      // The Mac connects. It adds its own protein to the data, then fetches the photo.
      'GET /',
      'GET /',
      'GET /contents/data.json',
      'PUT /contents/data.json',
      'GET /contents/photos/photo-1.jpg',
      // The phone takes in what the Mac added and has nothing new to send.
      'GET /',
      'GET /contents/data.json',
    ])
  })

  test('the photo of a recipe removed for good on one device leaves the repository', async () => {
    const github = fakeGitHub()
    const phone = fakeDevice(github, docWith('Phở bò', 'photo-1'))
    phone.photos.set('photo-1', PHOTO)
    const mac = fakeDevice(github, emptyDoc())
    await phone.sync.connect(SETTINGS)
    await mac.sync.connect(SETTINGS)
    expect(github.bytes('photos/photo-1.jpg')).toEqual(PHOTO_BYTES)

    const ctx = { today: '2027-01-04', newId: () => 'id' }
    const removed = removeRecipe('pho')(mac.doc(), { ...ctx, stamp: 8 })
    await mac.mergeIn(removeRecipeForGood('pho')(removed, { ...ctx, stamp: 9 }))
    await mac.sync.syncNow()
    await phone.sync.syncNow()

    expect(github.bytes('photos/photo-1.jpg')).toBeUndefined()
    expect(phone.doc().recipes.pho).toMatchObject({ gone: true, name: 'Phở bò' })
    expect(phone.sync.getStatus().state).toBe('synced')
    expect(github.sent('DELETE').map((call) => call.path)).toEqual([
      `${REPOSITORY}/contents/photos/photo-1.jpg`,
    ])
  })
})
