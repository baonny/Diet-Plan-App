import { Beef, MonitorSmartphone } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useDoc } from '../app/store'
import { useSyncStatus } from '../app/sync'
import { activeProteins } from '../core/proteins'
import { PageHeader } from '../ui/PageHeader'
import { InstallSheet } from './settings/InstallSheet'
import { SettingsRow } from './settings/SettingsRow'
import { SyncStatusIcon } from './settings/SyncStatusIcon'
import { statusLook } from './settings/syncStatus'

export function SettingsScreen() {
  const doc = useDoc()
  const syncStatus = useSyncStatus()
  const [installOpen, setInstallOpen] = useState(false)
  const proteins = activeProteins(doc).length

  return (
    <>
      <PageHeader title="Settings" />
      {/* The role keeps it a list for VoiceOver, which drops a list without bullets. */}
      <ul role="list" className="flex flex-col gap-3">
        <li>
          <Link to="/settings/proteins" className="pressable block rounded-card">
            <SettingsRow
              icon={<Beef aria-hidden className="size-5" />}
              title="Proteins"
              text={`${proteins} ${proteins === 1 ? 'protein' : 'proteins'} in use`}
            />
          </Link>
        </li>
        <li>
          <Link to="/settings/sync" className="pressable block rounded-card">
            <SettingsRow
              icon={<SyncStatusIcon status={syncStatus} className="size-5" />}
              title="Sync"
              text={statusLook(syncStatus).words}
            />
          </Link>
        </li>
        <li>
          <button
            type="button"
            onClick={() => setInstallOpen(true)}
            className="pressable block w-full rounded-card text-left"
          >
            <SettingsRow
              icon={<MonitorSmartphone aria-hidden className="size-5" />}
              title="Install this app"
              text="Put Dinner Plan on your phone or Mac"
            />
          </button>
        </li>
      </ul>
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
    </>
  )
}
