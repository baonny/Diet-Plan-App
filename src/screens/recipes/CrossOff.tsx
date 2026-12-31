import type { ReactNode } from 'react'
import { cx } from '../../ui/cx'

interface CrossOffProps {
  crossed: boolean
  onToggle: () => void
  /** How what is inside is lined up, such as "items-center". */
  className?: string
  children: ReactNode
}

/** A line of a recipe that a tap crosses off, and another tap brings back. */
export function CrossOff({ crossed, onToggle, className, children }: CrossOffProps) {
  return (
    <button
      type="button"
      aria-pressed={crossed}
      onClick={onToggle}
      className={cx(
        // A little wider than its words, so the wash under a finger does not hug them.
        'pressable -mx-2 flex min-h-11 w-[calc(100%+1rem)] rounded-control px-2 py-2 text-left',
        crossed && 'text-ink-muted line-through',
        className,
      )}
    >
      {children}
    </button>
  )
}
