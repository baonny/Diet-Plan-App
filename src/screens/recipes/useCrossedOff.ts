import { useState } from 'react'

/**
 * Which lines of a list are crossed off, by their place in it, and `toggle(index)` to cross one
 * off or bring it back. Nothing is saved: the list starts afresh the next time it is opened.
 */
export function useCrossedOff(): [ReadonlySet<number>, (index: number) => void] {
  const [crossed, setCrossed] = useState<ReadonlySet<number>>(new Set())

  function toggle(index: number) {
    setCrossed((now) => {
      const next = new Set(now)
      if (!next.delete(index)) next.add(index)
      return next
    })
  }

  return [crossed, toggle]
}
