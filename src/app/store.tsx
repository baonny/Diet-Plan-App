import {
  createContext,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import type { Command, Doc, Id } from '../core/types'
import type { Store, Undo } from '../data/store'

// The provider and the hooks that read from it live together in this one file. The only cost
// is during development: editing this file reloads the page instead of updating it in place.
/* oxlint-disable react/only-export-components */

const StoreContext = createContext<Store | null>(null)

export function StoreProvider({ store, children }: { store: Store; children: ReactNode }) {
  return <StoreContext value={store}>{children}</StoreContext>
}

export function useStore(): Store {
  const store = use(StoreContext)
  if (store === null) throw new Error('useStore needs a StoreProvider above it.')
  return store
}

/** The app's data. The component is drawn again whenever the data changes. */
export function useDoc(): Doc {
  const store = useStore()
  return useSyncExternalStore(store.subscribe, store.getDoc)
}

/** Makes a change to the data. The function it returns takes that change back (for Undo). */
export function useDispatch(): (command: Command) => Undo {
  return useStore().dispatch
}

/** An address an <img> can show for a saved photo, or null while there is no photo to show. */
export function usePhotoUrl(photoId: Id | null): string | null {
  const store = useStore()
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    if (photoId === null) return
    let active = true
    let shown: string | null = null

    const show = async () => {
      const photo = await store.device.getPhoto(photoId)
      if (!active || photo === undefined) return
      if (shown !== null) URL.revokeObjectURL(shown)
      shown = URL.createObjectURL(photo)
      setUrl(shown)
    }

    void show()
    // The recipe can reach this device before its photo does, so wait for the photo too.
    const unsubscribe = store.subscribePhotos((id) => {
      if (id === photoId) void show()
    })

    return () => {
      active = false
      unsubscribe()
      if (shown !== null) URL.revokeObjectURL(shown)
      setUrl(null)
    }
  }, [store, photoId])

  return url
}
