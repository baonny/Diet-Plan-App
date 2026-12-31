import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cx } from '../../ui/cx'

interface BottomBarProps {
  /** On desktop the bar closes the content instead of lying along the bottom of the window. */
  endsContentOnDesktop?: boolean
  children: ReactNode
}

/**
 * The bar that holds a screen's main button. It lies along the bottom edge, above the tabs on
 * phones, and keeps the end of the page clear by as much room as it covers.
 */
export function BottomBar({ endsContentOnDesktop = false, children }: BottomBarProps) {
  const bar = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)

  useEffect(() => {
    const element = bar.current
    if (element === null) return
    // Its height changes with its words and with the width of the screen.
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <div style={{ height }} className={cx(endsContentOnDesktop && 'lg:hidden')} />
      <div
        ref={bar}
        className={cx(
          'fixed inset-x-0 bottom-[calc(var(--spacing-tab-bar)+env(safe-area-inset-bottom))] z-10 border-t border-line bg-surface pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] lg:bottom-0',
          // In its place at the end of the content, and still in view while the page is longer.
          endsContentOnDesktop ? 'lg:sticky lg:mt-6 lg:bg-page' : 'lg:left-rail',
        )}
      >
        <div className={cx('mx-auto max-w-content px-4 py-3', endsContentOnDesktop && 'lg:px-0')}>
          {children}
        </div>
      </div>
    </>
  )
}
