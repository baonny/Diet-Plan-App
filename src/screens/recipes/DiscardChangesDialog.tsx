import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'

interface DiscardChangesDialogProps {
  open: boolean
  /** Called for Keep editing, Esc and a tap outside. */
  onKeepEditing: () => void
  onDiscard: () => void
}

/** Asks before the recipe form is left with something typed in it that was not saved. */
export function DiscardChangesDialog({
  open,
  onKeepEditing,
  onDiscard,
}: DiscardChangesDialogProps) {
  return (
    <Sheet
      open={open}
      onClose={onKeepEditing}
      title="Discard your changes?"
      footer={
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button variant="secondary" data-autofocus onClick={onKeepEditing}>
            Keep editing
          </Button>
          <Button variant="danger" onClick={onDiscard}>
            Discard changes
          </Button>
        </div>
      }
    >
      What you changed in this recipe has not been saved.
    </Sheet>
  )
}
