import type { Doc, Id } from '../core/types'

/** Where the synced copy lives: a private GitHub repository and a key that can write to it. */
export interface SyncSettings {
  owner: string
  repo: string
  token: string
}

/** What sync remembers on this device between runs. */
export interface SyncMemory {
  settings: SyncSettings | null
  /** Photos known to be in the repository already, so they are not uploaded again. */
  uploadedPhotoIds: Id[]
  /** Clock time (ms) of the last successful sync, or null if there has not been one. */
  lastSyncedAt: number | null
}

/** What sync needs from this device. Implemented in src/data. */
export interface Device {
  getDoc(): Doc
  /** Merges rows from the synced copy into this device's data, saves, and returns the result. */
  mergeIn(remote: Doc): Promise<Doc>
  /** Ids of photos saved on this device. */
  listPhotoIds(): Promise<Id[]>
  getPhoto(id: Id): Promise<Blob | undefined>
  putPhoto(id: Id, photo: Blob): Promise<void>
  loadSyncMemory(): Promise<SyncMemory>
  saveSyncMemory(memory: SyncMemory): Promise<void>
}

/** The data file as stored in the repository. `sha` identifies the exact version that was read. */
export interface RemoteData {
  json: unknown
  sha: string
}

export type RemoteFailure =
  | 'offline'
  /** The key was rejected: wrong, expired or revoked. */
  | 'auth'
  /** The repository does not exist or the key cannot see it. */
  | 'not-found'
  /** The repository is public, so anyone could read what is synced into it. */
  | 'not-private'
  | 'rate-limit'
  | 'server'

export class RemoteError extends Error {
  readonly failure: RemoteFailure

  constructor(failure: RemoteFailure, message: string) {
    super(message)
    this.name = 'RemoteError'
    this.failure = failure
  }
}

/** The repository, as sync sees it. Every method throws RemoteError when the call fails. */
export interface Remote {
  /** Reads the data file. null when the repository has no data file yet. */
  readData(): Promise<RemoteData | null>
  /**
   * Writes the data file, but only if the repository still holds the version that was read
   * (`previousSha`, or null when there was no file). Returns 'conflict' when it has moved on.
   */
  writeData(doc: Doc, previousSha: string | null): Promise<{ sha: string } | 'conflict'>
  /** null when the photo is not in the repository (yet). */
  readPhoto(id: Id): Promise<Blob | null>
  /** Succeeds quietly when the photo is already there. */
  writePhoto(id: Id, photo: Blob): Promise<void>
  /** Takes the photo out of the repository. Succeeds quietly when it is not there. */
  deletePhoto(id: Id): Promise<void>
}

/** What the screens show about sync. */
export type SyncStatus =
  | { state: 'off' }
  | { state: 'syncing' }
  | { state: 'synced'; at: number }
  | { state: 'offline' }
  | {
      state: 'needs-attention'
      reason:
        | 'auth'
        | 'not-found'
        | 'not-private'
        | 'not-ours'
        | 'newer'
        | 'invalid'
        | 'rate-limit'
        | 'server'
    }
