import { RefreshCw } from 'lucide-react'
import { useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { useSync } from '../../app/sync'
import { reloadToNewestVersion } from '../../app/UpdatePrompt'
import type { SyncSettings, SyncStatus } from '../../sync/ports'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { ConnectForm } from './ConnectForm'
import { SyncStatusCard } from './SyncStatusCard'
import { KeyStep, Step } from './SyncSteps'

interface SyncConnectedProps {
  status: SyncStatus
  /** The heading of the status card. The screen gives it the focus when this view appears. */
  heading: RefObject<HTMLHeadingElement | null>
  disconnecting: boolean
  onDisconnect: () => void
}

/** What a connected device shows: how sync is doing, and what can be done about it. */
export function SyncConnected({
  status,
  heading,
  disconnecting,
  onDisconnect,
}: SyncConnectedProps) {
  const sync = useSync()
  const settings = sync.getSettings()
  const [addingKey, setAddingKey] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [asking, setAsking] = useState(false)
  const keyStep = useRef<HTMLHeadingElement>(null)
  const addKey = useRef<HTMLButtonElement>(null)

  // Each of these three takes away the button that was pressed, so it hands the focus to
  // what takes the button's place. Where that is new, it is drawn at once to be there in time.
  function openKeyStep() {
    flushSync(() => setAddingKey(true))
    keyStep.current?.focus()
  }

  function closeKeyStep() {
    flushSync(() => setAddingKey(false))
    addKey.current?.focus()
  }

  async function reconnect(next: SyncSettings) {
    await sync.connect(next)
    heading.current?.focus()
    setAddingKey(false)
  }

  async function syncNow() {
    setSyncing(true)
    try {
      await sync.syncNow()
    } finally {
      setSyncing(false)
    }
  }

  const reason = status.state === 'needs-attention' ? status.reason : undefined
  const fix =
    reason === 'auth' && !addingKey ? (
      <Button ref={addKey} onClick={openKeyStep}>
        Add a new key
      </Button>
    ) : reason === 'newer' ? (
      <Button onClick={() => void reloadToNewestVersion()}>Reload</Button>
    ) : undefined

  return (
    <div className="flex flex-col gap-4">
      <SyncStatusCard status={status} heading={heading} action={fix} />
      {settings !== null && (
        <p className="text-ink-muted">
          Repository:{' '}
          <span className="font-bold wrap-anywhere text-ink">
            {settings.owner}/{settings.repo}
          </span>
        </p>
      )}

      {addingKey && settings !== null ? (
        <>
          <KeyStep number={1} heading={keyStep} />
          <Step number={2} title="Connect">
            <ConnectForm
              repository={{ owner: settings.owner, repo: settings.repo }}
              connect={reconnect}
              onCancel={closeKeyStep}
            />
          </Step>
        </>
      ) : (
        <>
          <Button
            variant="secondary"
            icon={RefreshCw}
            loading={syncing}
            onClick={() => void syncNow()}
            className="self-start"
          >
            Sync now
          </Button>
          <Card className="flex flex-col gap-1">
            <h2 className="text-lg font-extrabold">Set up your other device</h2>
            <p className="text-ink-muted">
              Open Dinner Plan there, go to Settings, then Sync. Use the same repository and make a
              new access key for that device.
            </p>
          </Card>
          <p className="text-sm text-ink-muted">
            The key is saved only on this device. Other websites you publish under the same GitHub
            account could read it, so use a key made just for this one repository.
          </p>
          <Button
            variant="ghost-danger"
            loading={disconnecting}
            onClick={() => setAsking(true)}
            className="self-start"
          >
            Disconnect this device
          </Button>
          <ConfirmDialog
            open={asking}
            title="Disconnect this device?"
            confirmLabel="Disconnect"
            destructive
            onConfirm={() => {
              setAsking(false)
              onDisconnect()
            }}
            onCancel={() => setAsking(false)}
          >
            <p>
              Your recipes, plans and diary stay on this device, but changes stop syncing. This
              device forgets its access key, so connecting again takes a new one.
            </p>
          </ConfirmDialog>
        </>
      )}
    </div>
  )
}
