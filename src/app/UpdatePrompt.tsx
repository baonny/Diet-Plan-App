import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useToast } from '../ui/useToast'

// The prompt and the reload it offers live together; the only cost is a full reload when
// editing this file.
/* oxlint-disable react/only-export-components */

/**
 * Reloads into the newest version of the app. A plain reload opens the version already on
 * this device again, so this first looks for a newer one and lets it take over.
 */
export async function reloadToNewestVersion(): Promise<void> {
  const reload = () => window.location.reload()
  const registration = await navigator.serviceWorker?.getRegistration().catch(() => undefined)
  // Without a connection there is nothing newer to find.
  await registration?.update().catch(() => {})
  const newer = registration?.waiting ?? registration?.installing
  if (!newer) return reload()

  navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true })
  const takeOver = () => {
    if (newer.state === 'installed') newer.postMessage({ type: 'SKIP_WAITING' })
    // It could not be set up, so the version on this device is the newest there is.
    if (newer.state === 'redundant') reload()
  }
  newer.addEventListener('statechange', takeOver)
  takeOver()
}

/**
 * Tells the user when a newer version of the app has been downloaded. The app never reloads
 * by itself: that could throw away a half-typed recipe.
 */
export function UpdatePrompt() {
  const toast = useToast()
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // An installed app can stay open for days, so look for a new version each time it is shown.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void registration?.update()
      })
    },
  })

  useEffect(() => {
    if (!needRefresh) return
    toast({
      message: 'A new version of Dinner Plan is ready.',
      action: { label: 'Reload', onAction: () => void updateServiceWorker(true) },
    })
  }, [needRefresh, toast, updateServiceWorker])

  return null
}
