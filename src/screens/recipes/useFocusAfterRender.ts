import { useEffect, useRef } from 'react'

/**
 * Returns `focusAfterRender(elementId)`. Call it together with a change: once the change is
 * on screen, the keyboard focus moves to that element. For when the control in use is about
 * to disappear, or the one to move to does not exist yet.
 */
export function useFocusAfterRender(): (elementId: string) => void {
  const wanted = useRef<string | null>(null)

  useEffect(() => {
    if (wanted.current === null) return
    document.getElementById(wanted.current)?.focus()
    wanted.current = null
  })

  return (elementId) => {
    wanted.current = elementId
  }
}
