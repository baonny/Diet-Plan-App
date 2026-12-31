import { openDB, type DBSchema } from 'idb'
import * as v from 'valibot'
import { parseDoc } from '../core/doc'
import { mergeDocs } from '../core/merge'
import { APP_ID, type Doc, type Id } from '../core/types'
import type { SyncMemory } from '../sync/ports'

/** Everything this device keeps between visits. */
export interface Db {
  /** The saved data, or null when nothing has been saved yet. */
  readDoc(): Promise<Doc | null>
  /** Adds `doc` to the saved data in one step and returns what is saved now. */
  mergeAndSave(doc: Doc): Promise<Doc>
  listPhotoIds(): Promise<Id[]>
  getPhoto(id: Id): Promise<Blob | undefined>
  putPhoto(id: Id, photo: Blob): Promise<void>
  /** Does nothing when the photo is not there. */
  deletePhoto(id: Id): Promise<void>
  readSyncMemory(): Promise<SyncMemory>
  writeSyncMemory(memory: SyncMemory): Promise<void>
  close(): void
}

interface Schema extends DBSchema {
  /** Two records: "doc" is all the app's data, "sync" is what sync remembers. */
  kv: { key: 'doc' | 'sync'; value: unknown }
  photos: { key: Id; value: Blob }
}

/** The shape of SyncMemory, so what was saved is checked before sync relies on it. */
const SyncMemorySchema = v.object({
  settings: v.nullable(v.object({ owner: v.string(), repo: v.string(), token: v.string() })),
  uploadedPhotoIds: v.array(v.string()),
  lastSyncedAt: v.nullable(v.number()),
})

/** Saved data that cannot be read is an error, never a reason to start afresh and overwrite it. */
function checked(saved: unknown): Doc {
  const parsed = parseDoc(saved)
  if (!parsed.ok) {
    throw new Error(`The data saved on this device could not be read (reason: ${parsed.reason}).`)
  }
  return parsed.doc
}

/**
 * Opens this device's storage. The name keeps it apart from other sites at the same address.
 * `onNewerVersion` is called when a later version of the app, open in another tab or window,
 * has to change the storage: this one then lets go of it and can no longer read or save.
 */
export async function openDb(
  name: string = APP_ID,
  onNewerVersion: () => void = () => {},
): Promise<Db> {
  const db = await openDB<Schema>(name, 1, {
    upgrade(database) {
      database.createObjectStore('kv')
      database.createObjectStore('photos')
    },
    blocking() {
      // The later version waits for as long as this stays open, and draws nothing meanwhile.
      db.close()
      onNewerVersion()
    },
  })

  return {
    async readDoc() {
      const saved = await db.get('kv', 'doc')
      return saved === undefined ? null : checked(saved)
    },

    async mergeAndSave(doc) {
      // Reading and writing in one transaction stops two open tabs overwriting each other.
      const tx = db.transaction('kv', 'readwrite')
      const merge = async () => {
        const saved = await tx.store.get('doc')
        const merged = saved === undefined ? doc : mergeDocs(checked(saved), doc)
        await tx.store.put(merged, 'doc')
        return merged
      }
      const [merged] = await Promise.all([merge(), tx.done])
      return merged
    },

    listPhotoIds: () => db.getAllKeys('photos'),

    getPhoto: (id) => db.get('photos', id),

    async putPhoto(id, photo) {
      await db.put('photos', photo, id)
    },

    deletePhoto: (id) => db.delete('photos', id),

    async readSyncMemory() {
      const saved = v.safeParse(SyncMemorySchema, await db.get('kv', 'sync'))
      return saved.success
        ? saved.output
        : { settings: null, uploadedPhotoIds: [], lastSyncedAt: null }
    },

    async writeSyncMemory(memory) {
      await db.put('kv', memory, 'sync')
    },

    close: () => db.close(),
  }
}
