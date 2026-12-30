import { createContext, use, useSyncExternalStore, type ReactNode } from 'react'
import type { Sync } from '../sync/engine'
import type { SyncStatus } from '../sync/ports'

// The provider and its hooks live together; the only cost is a full reload when editing this file.
/* oxlint-disable react/only-export-components */

const SyncContext = createContext<Sync | null>(null)

export function SyncProvider({ sync, children }: { sync: Sync; children: ReactNode }) {
  return <SyncContext value={sync}>{children}</SyncContext>
}

export function useSync(): Sync {
  const sync = use(SyncContext)
  if (sync === null) throw new Error('useSync needs a SyncProvider above it.')
  return sync
}

/** How sync is doing. The component is drawn again whenever that changes. */
export function useSyncStatus(): SyncStatus {
  const sync = useSync()
  return useSyncExternalStore(sync.subscribe, sync.getStatus)
}
