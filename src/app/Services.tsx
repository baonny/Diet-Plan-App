import { TriangleAlert } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { openStore, type Store } from '../data/store'
import { createSync, type Sync } from '../sync/engine'
import { checkAccess, createGitHubRemote } from '../sync/github'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { useToast } from '../ui/useToast'
import { StoreProvider } from './store'
import { SyncProvider } from './sync'

type Boot =
  | { state: 'starting' }
  | { state: 'ready'; store: Store; sync: Sync }
  | { state: 'failed'; message: string }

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
      })
      if (!wanted) return store.close()

      const sync = createSync({
        device: store.device,
        openRemote: createGitHubRemote,
        checkAccess,
        now: Date.now,
      })
      const onVisibility = () => {
        // Going out of view may be the last moment the app runs, so everything goes to disk.
        // Coming back is the moment to fetch what the other device changed.
        if (document.visibilityState === 'hidden') store.flush().catch(() => {})
        else sync.request()
      }
      const unsubscribe = store.subscribe(sync.request)
      document.addEventListener('visibilitychange', onVisibility)
      window.addEventListener('online', sync.request)
      shutDown = () => {
        unsubscribe()
        document.removeEventListener('visibilitychange', onVisibility)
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
  return (
    <StoreProvider store={boot.store}>
      <SyncProvider sync={boot.sync}>{children}</SyncProvider>
    </StoreProvider>
  )
}
