import type { SyncStatus } from '../../sync/ports'
import { cx } from '../../ui/cx'
import { statusLook } from './syncStatus'

interface SyncStatusIconProps {
  status: SyncStatus
  /** The icon's size. */
  className: string
}

/** The icon of a sync status. It turns while a sync is under way, unless motion is reduced. */
export function SyncStatusIcon({ status, className }: SyncStatusIconProps) {
  const { icon: Icon } = statusLook(status)
  return (
    <Icon
      aria-hidden
      className={cx(className, status.state === 'syncing' && 'motion-safe:animate-spin')}
    />
  )
}
