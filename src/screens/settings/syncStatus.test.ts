import { describe, expect, test } from 'vitest'
import type { SyncStatus } from '../../sync/ports'
import { isPaused, statusLook, statusSentence, syncedAgo } from './syncStatus'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

function paused(reason: Extract<SyncStatus, { state: 'needs-attention' }>['reason']): SyncStatus {
  return { state: 'needs-attention', reason }
}

describe('isPaused', () => {
  test.each(['auth', 'not-found', 'not-private', 'not-ours', 'newer', 'invalid'] as const)(
    'sync waits for the person when the reason is %s',
    (reason) => {
      expect(isPaused(paused(reason))).toBe(true)
    },
  )

  test.each<SyncStatus>([
    { state: 'off' },
    { state: 'syncing' },
    { state: 'synced', at: 5 },
    { state: 'offline' },
    paused('rate-limit'),
    paused('server'),
  ])('sync is not paused when it is %j', (status) => {
    expect(isPaused(status)).toBe(false)
  })
})

describe('statusLook', () => {
  test.each<[SyncStatus, string]>([
    [{ state: 'off' }, 'Sync is off'],
    [{ state: 'syncing' }, 'Syncing…'],
    [{ state: 'synced', at: 5 }, 'Everything is saved'],
    [{ state: 'offline' }, 'Offline'],
    [paused('auth'), 'Sync is paused'],
    [paused('invalid'), 'Sync is paused'],
    [paused('rate-limit'), 'Waiting for GitHub'],
    [paused('server'), 'Waiting for GitHub'],
  ])('%j reads "%s"', (status, words) => {
    expect(statusLook(status).words).toBe(words)
  })

  test('a paused sync and a waiting one have different icons', () => {
    expect(statusLook(paused('auth')).icon).not.toBe(statusLook(paused('server')).icon)
  })
})

describe('syncedAgo', () => {
  // Noon, so the day stays the same in every time zone the tests may run in.
  const at = new Date(2027, 0, 4, 12).getTime()

  test.each([
    [0, 'just now'],
    [MINUTE - 1, 'just now'],
    [MINUTE, '1 minute ago'],
    [5 * MINUTE + 59_000, '5 minutes ago'],
    [HOUR - 1, '59 minutes ago'],
    [HOUR, '1 hour ago'],
    [2 * HOUR + 59 * MINUTE, '2 hours ago'],
    [24 * HOUR - 1, '23 hours ago'],
    [24 * HOUR, 'on Mon 4 Jan'],
    [9 * 24 * HOUR, 'on Mon 4 Jan'],
  ])('%i ms later it reads "%s"', (later, words) => {
    expect(syncedAgo(at, at + later)).toBe(words)
  })

  test('a clock that is behind the sync still reads "just now"', () => {
    expect(syncedAgo(at, at - 20_000)).toBe('just now')
  })
})

describe('statusSentence', () => {
  test('there is nothing to add while sync is off or under way', () => {
    expect(statusSentence({ state: 'off' }, 0)).toBeNull()
    expect(statusSentence({ state: 'syncing' }, 0)).toBeNull()
  })

  test('a finished sync says how long ago it was', () => {
    expect(statusSentence({ state: 'synced', at: 1000 }, 1000 + 2 * MINUTE)).toBe(
      'Last synced 2 minutes ago.',
    )
  })

  test('every other status says what is going on', () => {
    expect(statusSentence({ state: 'offline' }, 0)).toBe(
      "Changes are saved on this device and will sync when you're back online.",
    )
    expect(statusSentence(paused('newer'), 0)).toBe(
      'Your other device uses a newer version of Dinner Plan. Reload this app to update it.',
    )
  })
})
