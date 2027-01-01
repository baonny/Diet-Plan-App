import { Sheet } from '../../ui/Sheet'

const WAYS = [
  {
    where: 'iPhone or iPad (Safari)',
    how: 'Tap the Share button (a square with an arrow pointing up), then Add to Home Screen.',
  },
  { where: 'Mac (Safari)', how: 'Choose File, then Add to Dock.' },
  {
    where: 'Chrome or Edge',
    how: 'Click the install icon at the right end of the address bar (a screen with a down arrow), or open the menu and choose Install.',
  },
]

interface InstallSheetProps {
  open: boolean
  onClose: () => void
}

/** How to put the app on a phone or a Mac, browser by browser. */
export function InstallSheet({ open, onClose }: InstallSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Install this app">
      <div className="flex flex-col gap-4">
        {WAYS.map(({ where, how }) => (
          <div key={where}>
            <h3 className="font-bold">{where}</h3>
            <p className="text-ink-muted">{how}</p>
          </div>
        ))}
        <p className="border-t border-line pt-4">
          The installed app keeps its own data, so connect Sync there to get your recipes.
        </p>
      </div>
    </Sheet>
  )
}
