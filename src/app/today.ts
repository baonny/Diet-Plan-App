import { useEffect, useState } from 'react'
import { localDate } from '../core/dates'
import type { IsoDate } from '../core/types'

/** Today's date where the user is. Updates when the day changes while the app is open. */
export function useToday(): IsoDate {
  const [today, setToday] = useState(() => localDate(new Date()))

  useEffect(() => {
    const refresh = () => setToday(localDate(new Date()))
    // Checking when the app comes back into view covers a phone that slept past midnight.
    document.addEventListener('visibilitychange', refresh)
    const timer = setInterval(refresh, 60_000)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      clearInterval(timer)
    }
  }, [])

  return today
}
