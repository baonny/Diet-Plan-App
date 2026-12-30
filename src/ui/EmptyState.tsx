import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cx } from './cx'

export interface EmptyStateProps {
  icon: LucideIcon
  title: string
  /** One sentence saying why there is nothing here, or what to do next. */
  text: string
  /** One button or link. */
  action?: ReactNode
  className?: string
}

/** What a screen shows in place of a list that has nothing in it yet. */
export function EmptyState({ icon: Icon, title, text, action, className }: EmptyStateProps) {
  return (
    <div className={cx('flex flex-col items-center gap-2 px-4 py-10 text-center', className)}>
      <span className="mb-2 flex size-16 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft">
        <Icon aria-hidden className="size-8" />
      </span>
      <h2 className="text-xl font-extrabold text-balance">{title}</h2>
      <p className="max-w-xs text-pretty text-ink-muted">{text}</p>
      {action !== undefined && <div className="mt-4">{action}</div>}
    </div>
  )
}
