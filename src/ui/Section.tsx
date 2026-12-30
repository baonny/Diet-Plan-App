import { useId, type ReactNode } from 'react'
import { cx } from './cx'

export interface SectionProps {
  title: string
  /** A number or short tally shown on the right of the title, such as "3 / 7". */
  count?: number | string
  /** One control shown on the right of the title. */
  action?: ReactNode
  className?: string
  children: ReactNode
}

/** A group of content under its own heading. */
export function Section({ title, count, action, className, children }: SectionProps) {
  const titleId = useId()

  return (
    <section aria-labelledby={titleId} className={cx('flex flex-col gap-2', className)}>
      <div className="flex min-h-11 items-center gap-3">
        <h2 id={titleId} className="min-w-0 flex-1 text-lg font-extrabold">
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
