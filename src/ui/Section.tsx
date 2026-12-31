import { useId, type ReactNode, type Ref } from 'react'
import { cx } from './cx'

export interface SectionProps {
  title: string
  /** Lets the heading take the keyboard focus, for when what had it has gone. */
  headingRef?: Ref<HTMLHeadingElement>
  /** A number or short tally shown on the right of the title, such as "3 / 7". */
  count?: number | string
  /** One control shown on the right of the title. */
  action?: ReactNode
  className?: string
  children: ReactNode
}

/** A group of content under its own heading. */
export function Section({ title, headingRef, count, action, className, children }: SectionProps) {
  const titleId = useId()

  return (
    <section aria-labelledby={titleId} className={cx('flex flex-col gap-2', className)}>
      <div className="flex min-h-11 items-center gap-3">
        <h2
          id={titleId}
          ref={headingRef}
          tabIndex={headingRef === undefined ? undefined : -1}
          // Only as wide as its words, so the focus ring sits neatly around them.
          className="mr-auto -ml-2 flex min-h-11 min-w-0 items-center rounded-control px-2 text-lg font-extrabold"
        >
          {title}
        </h2>
        {count !== undefined && (
          <span className="text-sm font-bold text-ink-muted tabular-nums">{count}</span>
        )}
        {action}
      </div>
      {children}
    </section>
  )
}
