import { useEffect, useState } from 'react'

/**
 * Keeps the screen from dimming and locking while `on` is set, for cooking with busy hands.
 * `supported` is false on a device that cannot do it, `failed` once the device said no.
 */
export function useKeepScreenOn() {
  const [on, setOn] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!on) return
    let wanted = true
    let lock: WakeLockSentinel | undefined

    async function hold() {
      if (document.visibilityState !== 'visible') return
      try {
        const held = await navigator.wakeLock.request('screen')
        if (wanted) lock = held
        else void held.release()
      } catch {
        // The device refuses when its battery is low, for one.
        if (!wanted) return
        setOn(false)
        setFailed(true)
      }
    }

    void hold()
    // The device lets the screen go whenever the app leaves the view, so it is asked again
    // each time the app comes back.
    document.addEventListener('visibilitychange', hold)
    return () => {
      wanted = false
      document.removeEventListener('visibilitychange', hold)
      void lock?.release()
    }
  }, [on])

  function set(next: boolean) {
    setFailed(false)
    setOn(next)
  }

  return { supported: 'wakeLock' in navigator, on, failed, set }
}
