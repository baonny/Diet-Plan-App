import { useEffect, useState } from 'react'

const REFRESH_MS = 30_000

/** The clock time in ms, refreshed often enough for "2 minutes ago" to stay true on screen. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), REFRESH_MS)
    return () => clearInterval(timer)
  }, [])

  return now
}
