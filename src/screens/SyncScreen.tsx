import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSync, useSyncStatus } from '../app/sync'
import type { SyncSettings } from '../sync/ports'
import { PageHeader } from '../ui/PageHeader'
import { useToast } from '../ui/useToast'
import { SyncConnected } from './settings/SyncConnected'
import { SyncSetup } from './settings/SyncSetup'

export function SyncScreen() {
  const sync = useSync()
  const status = useSyncStatus()
  const toast = useToast()
  // The setup stays on screen from pressing Connect until the first sync has ended. The view
  // that follows then shows how it went.
  const [connecting, setConnecting] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  // The heading of whichever view is on screen.
  const heading = useRef<HTMLHeadingElement>(null)

  /**
   * Runs a change that swaps one view for the other. The button that was pressed goes away
   * with the old view, so the focus then moves to the heading of the new one.
   */
  async function swapView(change: () => Promise<void>, setBusy: (busy: boolean) => void) {
    setBusy(true)
    try {
      await change()
    } finally {
      // Drawn at once, so the new heading is there to take the focus.
      flushSync(() => setBusy(false))
    }
    heading.current?.focus()
  }

  function connect(settings: SyncSettings) {
    return swapView(() => sync.connect(settings), setConnecting)
  }

  function disconnect() {
    swapView(sync.disconnect, setDisconnecting).catch(() => {
      toast({ tone: 'error', message: "Couldn't disconnect this device. Try again." })
    })
  }

  return (
    <>
      <PageHeader title="Sync" back={{ to: '/settings', label: 'Settings' }} />
      {status.state === 'off' || connecting ? (
        <SyncSetup heading={heading} connect={connect} />
      ) : (
        <SyncConnected
          status={status}
          heading={heading}
          disconnecting={disconnecting}
          onDisconnect={disconnect}
        />
      )}
    </>
  )
}
