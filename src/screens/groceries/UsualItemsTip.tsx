import { Lightbulb } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../ui/Button'
import { ButtonLink } from '../../ui/ButtonLink'

// Remembered on this device only: a tip is not worth a place in the synced data.
const HIDDEN_KEY = 'dinner-plan:usual-items-tip-hidden'

function wasHidden(): boolean {
  try {
    return localStorage.getItem(HIDDEN_KEY) !== null
  } catch {
    // A browser that keeps nothing: the tip shows again next time.
    return false
  }
}

/** Whether the tip was turned away on this device, and the way to turn it away. */
export function useTipHidden(): [hidden: boolean, hide: () => void] {
  const [hidden, setHidden] = useState(wasHidden)
  return [
    hidden,
    () => {
      setHidden(true)
      try {
        localStorage.setItem(HIDDEN_KEY, '1')
      } catch {
        // Hidden for this visit at least.
      }
    },
  ]
}

/** Tells someone who has never used them that usual items and shops exist. */
export function UsualItemsTip({ onHide }: { onHide: () => void }) {
  return (
    <aside
      aria-label="Tip"
      className="mb-4 flex flex-col gap-3 rounded-card bg-tint px-4 py-3 text-ink"
    >
      <p className="flex items-start gap-3">
        <Lightbulb aria-hidden className="mt-0.5 size-5 shrink-0" />
        <span>
          <span className="block font-bold">Always have salt or oil at home?</span>
          Mark them once and they stay off To buy. You can also group your list by shop.
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        <ButtonLink variant="secondary" to="/groceries/usual">
          Set up
        </ButtonLink>
        <Button variant="ghost" onClick={onHide}>
          Not now
        </Button>
      </div>
    </aside>
  )
}
