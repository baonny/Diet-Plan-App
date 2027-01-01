import { Cloud, CloudAlert, CloudCheck, CloudOff, RefreshCw, type LucideIcon } from 'lucide-react'
import { formatDay, localDate } from '../../core/dates'
import type { SyncStatus } from '../../sync/ports'

/*
 * How a sync status is put into an icon and words. The Sync screen, the Settings row and the
 * app's frame all read it from here, so they always say the same thing.
 */

type Reason = Extract<SyncStatus, { state: 'needs-attention' }>['reason']

/**
 * True when sync has stopped until the person does something about it. A slow or busy GitHub
 * does not count: the app tries again by itself.
 */
export function isPaused(status: SyncStatus): boolean {
  return (
    status.state === 'needs-attention' &&
    status.reason !== 'rate-limit' &&
    status.reason !== 'server'
  )
}

/** The icon of a status and the few words that go with it. */
export function statusLook(status: SyncStatus): { icon: LucideIcon; words: string } {
  switch (status.state) {
    case 'off':
      return { icon: Cloud, words: 'Sync is off' }
    case 'syncing':
      return { icon: RefreshCw, words: 'Syncing…' }
    case 'synced':
      return { icon: CloudCheck, words: 'Everything is saved' }
    case 'offline':
      return { icon: CloudOff, words: 'Offline' }
    case 'needs-attention':
      return isPaused(status)
        ? { icon: CloudAlert, words: 'Sync is paused' }
        : { icon: RefreshCw, words: 'Waiting for GitHub' }
  }
}

const WHY: Record<Reason, string> = {
  auth: "GitHub no longer accepts this device's access key. It may have run out. Your changes are safe on this device.",
  'not-found':
    "Can't open your repository. Check that it still exists and that the key is allowed to use it.",
  'not-private':
    'Your repository is public, so anyone could see your recipes. Make it private on GitHub, then press Sync now.',
  'not-ours':
    "The data file in that repository wasn't made by Dinner Plan, so the app left it alone. Disconnect this device, then connect a repository made just for this app.",
  newer: 'Your other device uses a newer version of Dinner Plan. Reload this app to update it.',
  invalid:
    "The saved copy can't be read, so the app left it alone. Nothing on this device was changed.",
  'rate-limit': 'GitHub asked the app to slow down. It will try again. Nothing is lost.',
  server: 'GitHub had a problem. The app will try again. Nothing is lost.',
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** "1 minute", "5 minutes". */
function counted(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

/**
 * How long ago a sync ended, in everyday words: "just now", "5 minutes ago", "2 hours ago",
 * and from a day on the day itself, "on Mon 4 Jan". `at` and `now` are clock times in ms.
 */
export function syncedAgo(at: number, now: number): string {
  const passed = now - at
  if (passed < MINUTE) return 'just now'
  if (passed < HOUR) return `${counted(Math.floor(passed / MINUTE), 'minute')} ago`
  if (passed < DAY) return `${counted(Math.floor(passed / HOUR), 'hour')} ago`
  return `on ${formatDay(localDate(new Date(at)))}`
}

/** The sentence the Sync screen puts under a status, or null when the few words say it all. */
export function statusSentence(status: SyncStatus, now: number): string | null {
  switch (status.state) {
    case 'off':
    case 'syncing':
      return null
    case 'synced':
      return `Last synced ${syncedAgo(status.at, now)}.`
    case 'offline':
      return "Changes are saved on this device and will sync when you're back online."
    case 'needs-attention':
      return WHY[status.reason]
  }
}
