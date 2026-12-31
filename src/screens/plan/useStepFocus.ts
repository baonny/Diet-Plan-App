import { useEffect, useRef, type RefObject } from 'react'

/**
 * For a sheet that asks its questions one after the other: give the returned ref to the box
 * around the step's content. Each step then starts with the focus on its `data-autofocus`
 * element, as the sheet itself does when it opens.
 */
export function useStepFocus(step: unknown): RefObject<HTMLDivElement | null> {
  const content = useRef<HTMLDivElement>(null)
  useEffect(() => {
    content.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
  }, [step])
  return content
}
