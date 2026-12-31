import { localDate } from '../core/dates'
import { emptyDoc } from '../core/doc'
import { latestStamp, mergeDocs, nextStamp, sameRows } from '../core/merge'
import { photosToErase } from '../core/recipes'
import { APP_ID, type Command, type Doc, type Id } from '../core/types'
import { undoOf } from '../core/undo'
import type { Device } from '../sync/ports'
import { openDb } from './db'

/** Takes one change back. Rows that were changed again since are left as they are. */
export type Undo = () => void

/**
 * The app's data while it is open: what the screens read, change and listen to.
 * Every function stands on its own, so it can be handed around without the store.
 */
export interface Store {
  getDoc(): Doc
  /** Calls `listener` after every change to the data. Returns a function that stops it. */
  subscribe(listener: () => void): () => void
  /**
   * Like `subscribe`, but only for changes made here with `dispatch`: not for the rows that
   * sync or another tab brought in.
   */
  subscribeOwnChanges(listener: () => void): () => void
  /**
   * Makes a change and returns the way to take it back. Listeners are told before this returns;
   * saving follows in the background.
   */
  dispatch(command: Command): Undo
  /** This device, as sync sees it. */
  device: Device
  /** Calls `listener` with the id of each photo saved from now on, by the user or by sync. */
  subscribePhotos(listener: (id: Id) => void): () => void
  savePhoto(id: Id, photo: Blob): Promise<void>
  /** Resolves when every change made so far is on disk. Rejects if it cannot be saved. */
  flush(): Promise<void>
  /** Lets go of the saved data, once any save still under way has finished. */
  close(): void
}

export interface StoreOptions {
  dbName?: string
  now?: () => number
  newId?: () => Id
  /** Called when a change could not be saved on this device. It stays in memory meanwhile. */
  onSaveError?: (error: unknown) => void
  /**
   * Called when a later version of the app, open in another tab or window, has taken over
   * the saved data. From then on this store can no longer save.
   */
  onNewerVersion?: () => void
}

function logSaveError(error: unknown): void {
  console.error('Dinner Plan could not save a change on this device.', error)
}

function logEraseError(error: unknown): void {
  console.error('Dinner Plan could not erase a photo from this device.', error)
}

function subscribeTo<T>(listeners: Set<T>, listener: T): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Loads what is saved on this device and keeps it in memory for the screens and for sync. */
export async function openStore({
  dbName = APP_ID,
  now = Date.now,
  newId = () => crypto.randomUUID(),
  onSaveError = logSaveError,
  onNewerVersion,
}: StoreOptions = {}): Promise<Store> {
  const db = await openDb(dbName, onNewerVersion)
  let doc = (await db.readDoc()) ?? emptyDoc()
  // True while `doc` holds changes that are not on disk yet.
  let unsaved = false
  // The save under way, if any. The next one waits for it.
  let saving = Promise.resolve()
  // The photos erased since the app opened, so each is erased once.
  const erased = new Set<Id>()

  const otherTabs = new BroadcastChannel(dbName)
  const listeners = new Set<() => void>()
  const ownChangeListeners = new Set<() => void>()
  const photoListeners = new Set<(id: Id) => void>()

  const getDoc = () => doc

  function notify(): void {
    for (const listener of listeners) listener()
  }

  /** Takes in rows from another tab or device. Returns true when they changed anything here. */
  function absorb(other: Doc): boolean {
    const merged = mergeDocs(doc, other)
    if (sameRows(merged, doc)) return false
    doc = merged
    notify()
    return true
  }

  /**
   * Erases from this device the photos of recipes that are gone for good. A photo that could
   * not be erased is tried again after the next save.
   */
  async function erasePhotos(): Promise<void> {
    for (const id of photosToErase(doc)) {
      if (erased.has(id)) continue
      await db.deletePhoto(id)
      erased.add(id)
    }
  }

  async function write(): Promise<void> {
    if (!unsaved) return
    // Cleared before the write, so a change made while it runs counts as unsaved again.
    unsaved = false
    const saved = await db.mergeAndSave(doc).catch((error: unknown) => {
      unsaved = true
      throw error
    })
    otherTabs.postMessage('saved')
    // The disk may have held rows that another tab wrote.
    absorb(saved)
    // Only now, with the recipe saved as gone for good, does its photo go. The save itself
    // worked, so a photo that stays behind is not reported as a failed save.
    await erasePhotos().catch(logEraseError)
  }

  /** Saves after any save already under way, never alongside it. Rejects if this save fails. */
  function save(): Promise<void> {
    const attempt = saving.then(write)
    // A failed save must not hold up the next one.
    saving = attempt.catch(() => {})
    return attempt
  }

  function dispatch(command: Command): Undo {
    const before = doc
    const moment = now()
    const next = command(doc, {
      // The newest stamp in the data is the latest one seen, also right after a merge.
      stamp: nextStamp(latestStamp(doc), moment),
      today: localDate(new Date(moment)),
      newId,
    })
    if (next === doc) return () => {}
    doc = next
    unsaved = true
    notify()
    for (const listener of ownChangeListeners) listener()
    // Nobody waits for this save, so a failure is reported. The change stays in memory and
    // goes to disk with the next save.
    save().catch(onSaveError)
    return () => {
      dispatch(undoOf(before, next))
    }
  }

  async function savePhoto(id: Id, photo: Blob): Promise<void> {
    await db.putPhoto(id, photo)
    for (const listener of photoListeners) listener(id)
  }

  /** Another tab saved something: take in what is on disk now. */
  async function catchUp(): Promise<void> {
    const saved = await db.readDoc()
    if (saved !== null) absorb(saved)
  }

  otherTabs.onmessage = () => {
    catchUp().catch((error: unknown) => {
      console.error('Dinner Plan could not read a change made in another tab.', error)
    })
  }

  return {
    getDoc,
    subscribe: (listener) => subscribeTo(listeners, listener),
    subscribeOwnChanges: (listener) => subscribeTo(ownChangeListeners, listener),
    dispatch,
    device: {
      getDoc,
      async mergeIn(remote) {
        if (absorb(remote)) unsaved = true
        await save()
        return doc
      },
      listPhotoIds: db.listPhotoIds,
      getPhoto: db.getPhoto,
      putPhoto: savePhoto,
      loadSyncMemory: db.readSyncMemory,
      saveSyncMemory: db.writeSyncMemory,
    },
    subscribePhotos: (listener) => subscribeTo(photoListeners, listener),
    savePhoto,
    flush: save,
    close() {
      // A save that is still under way finishes first, so closing never cuts one off.
      void saving.then(() => {
        otherTabs.close()
        db.close()
      })
    },
  }
}
