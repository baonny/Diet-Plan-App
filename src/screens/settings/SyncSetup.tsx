import type { Ref } from 'react'
import type { SyncSettings } from '../../sync/ports'
import { ConnectForm } from './ConnectForm'
import { KeyStep, RepositoryStep, Step } from './SyncSteps'

interface SyncSetupProps {
  /** Lets the screen give the intro's heading the focus. */
  heading: Ref<HTMLHeadingElement>
  connect: (settings: SyncSettings) => Promise<void>
}

/** What a device that is not connected yet shows: why to sync, and the three steps to get there. */
export function SyncSetup({ heading, connect }: SyncSetupProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2
          ref={heading}
          tabIndex={-1}
          className="self-start rounded-md text-xl font-extrabold text-balance"
        >
          Keep your Mac and phone in step
        </h2>
        <p className="text-ink-muted">
          {
            "Your recipes and plans are saved on this device. Sync also keeps a copy in a private place on GitHub that only you can open, and brings in what you change on your other device. It's free."
          }
        </p>
      </div>
      <RepositoryStep />
      <KeyStep number={2} />
      <Step number={3} title="Connect">
        <ConnectForm connect={connect} />
      </Step>
    </div>
  )
}
