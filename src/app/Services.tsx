import { TriangleAlert } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { APP_ID } from '../core/types'
import { openStore, type Store } from '../data/store'
import { createSync, type Sync } from '../sync/engine'
import { checkAccess, createGitHubRemote } from '../sync/github'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { useToast } from '../ui/useToast'
import { StoreProvider } from './store'
import { SyncProvider } from './sync'
import { reloadToNewestVersion } from './UpdatePrompt'

/** While the app stays in view, this is how often it fetches what the other device changed. */
const CHECK_EVERY_MS = 300_000

type Boot =
  | { state: 'starting' }
  | { state: 'ready'; store: Store; sync: Sync }
  | { state: 'failed'; message: string }
  | { state: 'outdated' }

/** Lets one tab sync at a time, in browsers that can arrange it. The others go without. */
function oneTabAtATime(job: () => Promise<void>): Promise<void> {
  return navigator.locks ? navigator.locks.request(`${APP_ID}-sync`, job) : job()
}

/**
 * Opens the data saved on this device, starts sync, and hands both to the screens.
 * It also decides when to sync and when to make sure everything is on disk.
 */
export function Services({ children }: { children: ReactNode }) {
  const toast = useToast()
  const [boot, setBoot] = useState<Boot>({ state: 'starting' })

  useEffect(() => {
    let wanted = true
    let shutDown = () => {}

    async function start() {
      const store = await openStore({
        onSaveError: () =>
          toast({
            tone: 'error',
            message:
              "Couldn't save that on this device. It is kept while the app stays open; free up some space and try again.",
          }),
        // This tab can no longer save, so it must not be worked in any further.
        onNewerVersion: () => setBoot({ state: 'outdated' }),
      })
      if (!wanted) return store.close()

      const sync = createSync({
        device: store.device,
        openRemote: createGitHubRemote,
        checkAccess,
        now: Date.now,
        exclusive: oneTabAtATime,
      })
      const onVisibility = () => {
        // Going out of view may be the last moment the app runs, so everything goes to disk
        // and what waits to be synced goes now. Coming back is the moment to fetch what the
        // other device changed.
        if (document.visibilityState === 'hidden') {
          store.flush().catch(() => {})
          sync.flush()
        } else sync.request()
      }
      // Only this tab's own changes ask for a sync. The rows a sync brings in must not ask
      // for another one.
      const unsubscribe = store.subscribeOwnChanges(sync.request)
      const checking = setInterval(() => {
        if (document.visibilityState === 'visible') sync.request()
      }, CHECK_EVERY_MS)
      document.addEventListener('visibilitychange', onVisibility)
      window.addEventListener('focus', sync.request)
      window.addEventListener('online', sync.request)
      shutDown = () => {
        unsubscribe()
        clearInterval(checking)
        document.removeEventListener('visibilitychange', onVisibility)
        window.removeEventListener('focus', sync.request)
        window.removeEventListener('online', sync.request)
        store.close()
      }

      // Asks the browser not to clear this app's data when the device runs low on space.
      void navigator.storage?.persist?.()
      void sync.start()
      setBoot({ state: 'ready', store, sync })
    }

    start().catch((error: unknown) => {
      if (wanted) setBoot({ state: 'failed', message: String(error) })
    })
    return () => {
      wanted = false
      shutDown()
    }
  }, [toast])

  if (boot.state === 'starting') return null
  if (boot.state === 'failed') {
    return (
      <EmptyState
        icon={TriangleAlert}
        title="Dinner Plan couldn't open its saved data"
        text={`Nothing was changed or deleted. Reloading often fixes it. (${boot.message})`}
        action={<Button onClick={() => window.location.reload()}>Reload</Button>}
        className="min-h-dvh justify-center p-6"
      />
    )
  }
  if (boot.state === 'outdated') {
    return (
      <EmptyState
        icon={TriangleAlert}
        title="Dinner Plan was updated in another window"
        text="This window still shows the older version and can no longer save. Reload it to carry on here."
        action={<Button onClick={() => void reloadToNewestVersion()}>Reload</Button>}
        className="min-h-dvh justify-center p-6"
      />
    )
  }
  return (
    <StoreProvider store={boot.store}>
      <SyncProvider sync={boot.sync}>{children}</SyncProvider>
    </StoreProvider>
  )
}
