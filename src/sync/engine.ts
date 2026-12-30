import { live, parseDoc } from '../core/doc'
import { sameRows } from '../core/merge'
import type { Doc, Id } from '../core/types'
import {
  RemoteError,
  type Device,
  type Remote,
  type SyncMemory,
  type SyncSettings,
  type SyncStatus,
} from './ports'

/**
 * After a quiet spell a change is sent almost at once, so it reaches the other device before
 * this one is put away. The short wait lets one action's changes go together.
 */
const REQUEST_DELAY_MS = 1_000
/** GitHub asks for only a few saves a minute, so cycles start at least this far apart. */
const MIN_GAP_MS = 20_000
/** A cycle starts over when another device saved first. This is how many rounds it gets. */
const MAX_ROUNDS = 4
/**
 * After a hiccup (no connection, GitHub busy) sync tries again by itself: first after the
 * first wait, then after the next, and from then on after the longest wait.
 */
const RETRY_WAITS_MS = [30_000, 60_000, 120_000, 300_000]
const LONGEST_RETRY_WAIT_MS = 900_000

const NOTHING_REMEMBERED: SyncMemory = { settings: null, uploadedPhotoIds: [], lastSyncedAt: null }

export interface Sync {
  getStatus(): SyncStatus
  /** Calls `listener` after every change of status. Returns a function that stops it. */
  subscribe(listener: () => void): () => void
  /** The connected repository and its key, or null while sync is off. */
  getSettings(): SyncSettings | null
  /** Call once when the app opens: syncs straight away if a repository is connected. */
  start(): Promise<void>
  /**
   * Turns sync on. Throws the RemoteError of `checkAccess` when the key cannot see the
   * repository, and saves nothing then. Otherwise resolves after the first sync has ended.
   */
  connect(settings: SyncSettings): Promise<void>
  /** Turns sync off on this device. The data on the device stays as it is. */
  disconnect(): Promise<void>
  /** Asks for a sync soon. Calls close together lead to one sync. Does nothing while sync is off. */
  request(): void
  /** Syncs now and resolves when that sync has ended. The status says how it went. */
  syncNow(): Promise<void>
}

export interface SyncDeps {
  device: Device
  openRemote: (settings: SyncSettings) => Remote
  checkAccess: (settings: SyncSettings) => Promise<void>
  /** The clock, in milliseconds. */
  now: () => number
}

/** The photos of the recipes that have not been removed. */
function photoIds(doc: Doc): Id[] {
  const ids = live(doc.recipes)
    .map((recipe) => recipe.photoId)
    .filter((id) => id !== null)
  return [...new Set(ids)]
}

/** What is remembered about one repository says nothing about another. */
function sameRepository(a: SyncSettings | null, b: SyncSettings): boolean {
  return a !== null && a.owner === b.owner && a.repo === b.repo
}

/** True for a failure that may be gone the next time, without the user doing anything. */
function isHiccup(status: SyncStatus): boolean {
  if (status.state === 'offline') return true
  return (
    status.state === 'needs-attention' &&
    (status.reason === 'server' || status.reason === 'rate-limit')
  )
}

/** How a cycle that failed shows in the status. */
function failureStatus(error: unknown): SyncStatus {
  if (!(error instanceof RemoteError)) {
    // A failure on this device itself (its storage is full, say) has no status of its own.
    // It is logged and shown as a hiccup to try again, so the status never sticks on "syncing".
    console.error('Dinner Plan could not sync.', error)
    return { state: 'needs-attention', reason: 'server' }
  }
  const { failure } = error
  return failure === 'offline'
    ? { state: 'offline' }
    : { state: 'needs-attention', reason: failure }
}

export function createSync({ device, openRemote, checkAccess, now }: SyncDeps): Sync {
  let memory = NOTHING_REMEMBERED
  let status: SyncStatus = { state: 'off' }
  const listeners = new Set<() => void>()

  /** Ends when the job under way has ended. The next job waits for it. */
  let turn = Promise.resolve()
  /** The cycle that is waiting for its turn, if any. */
  let waiting: Promise<void> | null = null
  /** The sync booked for later, by request() or as a retry. */
  let timer: ReturnType<typeof setTimeout> | undefined
  let lastStartedAt = -Infinity
  /** How many cycles in a row ended in a hiccup. */
  let hiccups = 0

  function setStatus(next: SyncStatus): void {
    status = next
    for (const listener of listeners) listener()
  }

  async function remember(next: SyncMemory): Promise<void> {
    await device.saveSyncMemory(next)
    memory = next
  }

  /** Notes that a photo is in the repository, so it is not uploaded again. */
  function rememberPhoto(id: Id): Promise<void> {
    return remember({ ...memory, uploadedPhotoIds: [...memory.uploadedPhotoIds, id] })
  }

  /**
   * Runs jobs strictly one after another. Everything that touches what sync remembers takes
   * a turn, so a cycle never overlaps another cycle, a connect or a disconnect.
   */
  function inTurn(job: () => Promise<void>): Promise<void> {
    const done = turn.then(job)
    // A job that fails must not hold up the next one.
    turn = done.catch(() => {})
    return done
  }

  /** Sends photos to the repository one at a time, as GitHub asks. */
  async function uploadPhotos(remote: Remote, ids: Id[]): Promise<void> {
    for (const id of ids) {
      const photo = await device.getPhoto(id)
      if (!photo) continue
      await remote.writePhoto(id, photo)
      await rememberPhoto(id)
    }
  }

  async function downloadPhotos(remote: Remote, ids: Id[]): Promise<void> {
    for (const id of ids) {
      const photo = await remote.readPhoto(id)
      // The device that took the photo has not uploaded it yet. A later cycle tries again.
      if (!photo) continue
      await device.putPhoto(id, photo)
      await rememberPhoto(id)
    }
  }

  /**
   * One round of a cycle: read the repository, merge, send what is new, fetch missing photos.
   * 'conflict' means another device saved in the meantime, so the round has to start over.
   */
  async function syncRound(remote: Remote): Promise<SyncStatus | 'conflict'> {
    const file = await remote.readData()
    const parsed = file && parseDoc(file.json)
    // A file this app cannot read may be someone else's, damaged, or from a newer version
    // of the app. It is never written over.
    if (parsed && !parsed.ok) return { state: 'needs-attention', reason: parsed.reason }
    const theirs = parsed?.doc

    // Data goes up in the same checked form it comes down in. That keeps the comparison below
    // fair, and data this app could not read back is never uploaded.
    const local = parseDoc(theirs ? await device.mergeIn(theirs) : device.getDoc())
    if (!local.ok) return { state: 'needs-attention', reason: local.reason }
    const merged = local.doc

    const wanted = photoIds(merged)
    const onDevice = new Set(await device.listPhotoIds())
    const toUpload = wanted.filter(
      (id) => onDevice.has(id) && !memory.uploadedPhotoIds.includes(id),
    )
    const toDownload = wanted.filter((id) => !onDevice.has(id))

    // The data goes first: it is small and it is what must not be lost. A recipe whose photo
    // has not arrived yet simply shows without one on the other device until it does.
    if (!theirs || !sameRows(merged, theirs)) {
      const written = await remote.writeData(merged, file?.sha ?? null)
      if (written === 'conflict') return 'conflict'
    }
    await uploadPhotos(remote, toUpload)
    await downloadPhotos(remote, toDownload)

    const at = now()
    await remember({ ...memory, lastSyncedAt: at })
    return { state: 'synced', at }
  }

  /** Runs the rounds of one cycle and says how it ended. Never throws. */
  async function outcome(settings: SyncSettings): Promise<SyncStatus> {
    try {
      const remote = openRemote(settings)
      for (let round = 1; round <= MAX_ROUNDS; round += 1) {
        const result = await syncRound(remote)
        if (result !== 'conflict') return result
      }
      // Another device saved first every time. Nothing is lost: a later cycle tries again.
      return { state: 'needs-attention', reason: 'server' }
    } catch (error) {
      return failureStatus(error)
    }
  }

  function unbook(): void {
    clearTimeout(timer)
    timer = undefined
  }

  /** Books a cycle for later, in place of any that was booked before. */
  function book(wait: number): void {
    unbook()
    timer = setTimeout(() => {
      timer = undefined
      void runCycle()
    }, wait)
  }

  async function cycle(): Promise<void> {
    const { settings } = memory
    if (!settings) return
    // This cycle takes every change made up to now with it, so the booked sync can go.
    unbook()
    lastStartedAt = now()
    setStatus({ state: 'syncing' })
    const result = await outcome(settings)
    setStatus(result)

    if (!isHiccup(result)) {
      hiccups = 0
      return
    }
    // A request made during this cycle has already booked the next one, and sooner.
    if (timer === undefined) book(RETRY_WAITS_MS[hiccups] ?? LONGEST_RETRY_WAIT_MS)
    hiccups += 1
  }

  /**
   * Runs a cycle as soon as the job under way, if any, has ended. Callers that arrive while
   * a cycle is already waiting share that one.
   */
  function runCycle(): Promise<void> {
    waiting ??= inTurn(() => {
      waiting = null
      return cycle()
    })
    return waiting
  }

  return {
    getStatus: () => status,

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    getSettings: () => memory.settings,

    async start() {
      await inTurn(async () => {
        memory = await device.loadSyncMemory()
      })
      await runCycle()
    },

    async connect({ owner, repo, token }) {
      const settings = { owner: owner.trim(), repo: repo.trim(), token: token.trim() }
      await checkAccess(settings)
      await inTurn(() =>
        remember(
          sameRepository(memory.settings, settings)
            ? { ...memory, settings }
            : { ...NOTHING_REMEMBERED, settings },
        ),
      )
      await runCycle()
    },

    disconnect: () =>
      inTurn(async () => {
        unbook()
        hiccups = 0
        await remember(NOTHING_REMEMBERED)
        setStatus({ state: 'off' })
      }),

    request() {
      if (!memory.settings) return
      book(Math.max(REQUEST_DELAY_MS, lastStartedAt + MIN_GAP_MS - now()))
    },

    syncNow: runCycle,
  }
}
