import type { ReactNode, Ref } from 'react'
import type { SyncStatus } from '../../sync/ports'
import { Card } from '../../ui/Card'
import { cx } from '../../ui/cx'
import { SyncStatusIcon } from './SyncStatusIcon'
import { isPaused, statusLook, statusSentence } from './syncStatus'
import { useNow } from './useNow'

interface SyncStatusCardProps {
  status: SyncStatus
  /** Lets the screen give the card's heading the focus. */
  heading: Ref<HTMLHeadingElement>
  /** The one button that sorts this status out, when there is one. */
  action?: ReactNode
}

/** The round patch behind the icon: amber while sync is paused, green when all is saved. */
function patchColours(status: SyncStatus): string {
  if (isPaused(status)) return 'bg-warning-soft text-on-warning-soft'
  if (status.state === 'synced') return 'bg-accent-soft text-on-accent-soft'
  return 'bg-primary-soft text-on-primary-soft'
}

/** How sync is doing: an icon, a few words and a sentence. A change of status is read out. */
export function SyncStatusCard({ status, heading, action }: SyncStatusCardProps) {
  const now = useNow()
  const sentence = statusSentence(status, now)
  const detail = sentence !== null && <p className="text-ink-muted">{sentence}</p>
  // "Last synced 2 minutes ago" changes by the minute. It stays outside the part that is read
  // out, or a screen reader would repeat it every minute.
  const readOut = status.state !== 'synced'

  return (
    <Card className="flex items-start gap-3">
      <span
        className={cx(
          'flex size-11 shrink-0 items-center justify-center rounded-full',
          patchColours(status),
        )}
      >
        <SyncStatusIcon status={status} className="size-6" />
      </span>
      <div className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-1">
        <div role="status" className="flex flex-col gap-1">
          <h2 ref={heading} tabIndex={-1} className="self-start rounded-md text-lg font-extrabold">
            {statusLook(status).words}
          </h2>
          {readOut && detail}
        </div>
        {!readOut && detail}
        {action !== undefined && <div className="mt-2">{action}</div>}
      </div>
    </Card>
  )
}
