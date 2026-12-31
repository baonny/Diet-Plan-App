import { afterEach, expect, test, vi } from 'vitest'
import { reloadToNewestVersion } from './UpdatePrompt'

/** A version of the app that the browser has downloaded, or is still setting up. */
function fakeWorker(state: ServiceWorkerState) {
  const listeners: Array<() => void> = []
  const worker = {
    state,
    postMessage: vi.fn(),
    addEventListener: (_type: 'statechange', listener: () => void) => listeners.push(listener),
    become(next: ServiceWorkerState) {
      worker.state = next
      for (const listener of listeners) listener()
    },
  }
  return worker
}

type Worker = ReturnType<typeof fakeWorker>

/** The browser, as far as updating goes. `found` is what looking for a newer version brings. */
function fakeBrowser(found: { waiting?: Worker; installing?: Worker } | 'no-connection' | null) {
  const reload = vi.fn()
  let takenOver = () => {}
  const registration = {
    waiting: undefined as Worker | undefined,
    installing: undefined as Worker | undefined,
    async update() {
      if (found === 'no-connection') throw new TypeError('Failed to fetch')
      Object.assign(registration, found)
    },
  }
  vi.stubGlobal('window', { location: { reload } })
  vi.stubGlobal('navigator', {
    serviceWorker: {
      getRegistration: async () => (found === null ? undefined : registration),
      addEventListener(_type: 'controllerchange', listener: () => void) {
        takenOver = listener
      },
    },
  })
  return { reload, takeOver: () => takenOver() }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('a newer version that is already downloaded takes over, and then the app reloads', async () => {
  const waiting = fakeWorker('installed')
  const browser = fakeBrowser({ waiting })

  await reloadToNewestVersion()
  expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
  expect(browser.reload).not.toHaveBeenCalled()

  browser.takeOver()
  expect(browser.reload).toHaveBeenCalledTimes(1)
})

test('a newer version that is found only now is waited for before it takes over', async () => {
  const installing = fakeWorker('installing')
  const browser = fakeBrowser({ installing })

  await reloadToNewestVersion()
  expect(installing.postMessage).not.toHaveBeenCalled()

  installing.become('installed')
  expect(installing.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
  expect(browser.reload).not.toHaveBeenCalled()
})

test('a newer version that cannot be set up leads to a plain reload', async () => {
  const installing = fakeWorker('installing')
  const browser = fakeBrowser({ installing })
  await reloadToNewestVersion()

  installing.become('redundant')

  expect(browser.reload).toHaveBeenCalledTimes(1)
})

test.each([
  { name: 'there is no newer version', found: {} },
  { name: 'there is no connection to look for one', found: 'no-connection' as const },
  { name: 'the app is not installed in the browser', found: null },
])('the app reloads as it is when $name', async ({ found }) => {
  const browser = fakeBrowser(found)

  await reloadToNewestVersion()

  expect(browser.reload).toHaveBeenCalledTimes(1)
})
