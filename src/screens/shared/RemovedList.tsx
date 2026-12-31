import { useState, type ReactNode } from 'react'
import type { Id } from '../../core/types'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Section } from '../../ui/Section'
import { afterDialogCloses } from './afterDialogCloses'

interface RemovedListProps<T extends { id: Id }> {
  /** The heading, such as "Removed recipes". */
  title: string
  items: T[]
  /** What a row shows for an item, such as a recipe's name. */
  name: (item: T) => string
  /** What the buttons and the question call it, when the name alone is not enough: "plan 4–10 Jan". */
  spokenName?: (item: T) => string
  /** The id of an item's Restore button, so the focus can be sent to it. */
  restoreId: (item: T) => string
  /** Why an item cannot come back right now, if it cannot. */
  restoreBlocked?: (item: T) => string | undefined
  /** Why an item cannot go for good right now, if it cannot. */
  forGoodBlocked?: (item: T) => string | undefined
  /** `neighbour` is the row beside the one that is about to go. */
  onRestore: (item: T, neighbour: T | undefined) => void
  /** Called once the person has said they are sure. */
  onRemoveForGood: (item: T) => void
  /** What removing for good does to this kind of thing, in a sentence or two. */
  children: ReactNode
}

/**
 * The things that were removed, each with the way back and the way to remove it for good,
 * which asks first. Shows nothing when there are none.
 */
export function RemovedList<T extends { id: Id }>({
  title,
  items,
  name,
  spokenName = name,
  restoreId,
  restoreBlocked,
  forGoodBlocked,
  onRestore,
  onRemoveForGood,
  children,
}: RemovedListProps<T>) {
  // The item stays set while the question closes, so its title does not change.
  const [asking, setAsking] = useState<T | null>(null)
  const [open, setOpen] = useState(false)

  function neighbourOf(item: T): T | undefined {
    const at = items.findIndex((other) => other.id === item.id)
    return items[at + 1] ?? items[at - 1]
  }

  function removeForGood() {
    // A second press while the question closes must not remove again.
    if (asking === null || !open) return
    setOpen(false)
    const neighbour = neighbourOf(asking)
    onRemoveForGood(asking)
    // The row goes, and its buttons with it: the row beside it takes the focus.
    if (neighbour !== undefined) {
      afterDialogCloses(() => document.getElementById(restoreId(neighbour))?.focus())
    }
  }

  return (
    <>
      {items.length > 0 && (
        <Section title={title} count={items.length}>
          <Card className="py-2">
            <ul role="list" className="divide-y divide-line">
              {items.map((item) => {
                const restoreReason = restoreBlocked?.(item)
                const forGoodReason = forGoodBlocked?.(item)
                return (
                  <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <p className="min-w-0 flex-1 basis-32 font-bold wrap-anywhere">{name(item)}</p>
                    <div className="flex flex-wrap items-start gap-2">
                      <Button
                        id={restoreId(item)}
                        variant="secondary"
                        aria-label={`Restore ${spokenName(item)}`}
                        disabled={restoreReason !== undefined}
                        disabledReason={restoreReason}
                        onClick={() => onRestore(item, neighbourOf(item))}
                      >
                        Restore
                      </Button>
                      <Button
                        variant="ghost-danger"
                        aria-label={`Remove ${spokenName(item)} for good`}
                        disabled={forGoodReason !== undefined}
                        disabledReason={forGoodReason}
                        onClick={() => {
                          setAsking(item)
                          setOpen(true)
                        }}
                      >
                        Remove for good
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Card>
        </Section>
      )}

      <ConfirmDialog
        open={open}
        title={asking === null ? '' : `Remove ${spokenName(asking)} for good?`}
        confirmLabel="Remove for good"
        destructive
        onConfirm={removeForGood}
        onCancel={() => setOpen(false)}
      >
        <p>This can't be undone. {children}</p>
      </ConfirmDialog>
    </>
  )
}
