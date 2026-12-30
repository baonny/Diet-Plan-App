import { CircleCheck, Info, TriangleExclamationPoint } from 'lucide-react'
import type { ReactNode } from 'react'
import { cx } from './cx'

const tones = {
  info: { icon: Info, colours: 'bg-tint text-ink' },
  warning: { icon: TriangleExclamationPoint, colours: 'bg-warning-soft text-on-warning-soft' },
  success: { icon: CircleCheck, colours: 'bg-accent-soft text-on-accent-soft' },
}

export interface BannerProps {
  tone?: keyof typeof tones
  /** One control shown beside the message. */
  action?: ReactNode
  className?: string
  /** The message: one short sentence. */
  children: ReactNode
}

/** A strip across the page that tells the person something about what is below it. */
export function Banner({ tone = 'info', action, className, children }: BannerProps) {
  const { icon: Icon, colours } = tones[tone]

  return (
    <div
      className={cx(
        'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card px-4 py-3',
        colours,
        className,
      )}
    >
      <Icon aria-hidden className="size-5 shrink-0" />
      <p className="min-w-0 flex-1 basis-40 font-bold">{children}</p>
      {action}
    </div>
  )
}
