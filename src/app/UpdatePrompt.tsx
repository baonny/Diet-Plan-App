import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useToast } from '../ui/useToast'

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
