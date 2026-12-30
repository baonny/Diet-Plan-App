import type { ReactNode } from 'react'
import { Button } from './Button'
import { Sheet } from './Sheet'

export interface ConfirmDialogProps {
  open: boolean
  /** The question, for example "Delete this recipe?". */
  title: string
  /** What will happen, in a sentence or two. */
  children?: ReactNode
  /** Names the action, for example "Delete recipe". Never "OK". */
  confirmLabel: string
  onConfirm: () => void
  /** Called for Cancel, Esc and a tap outside. */
  onCancel: () => void
  /** For an action that removes something: the confirm button turns red. */
  destructive?: boolean
}

/** Asks before doing something that cannot be undone. Opens with the focus on Cancel. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  onConfirm,
  onCancel,
  destructive = false,
}: ConfirmDialogProps) {
  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button variant="secondary" data-autofocus onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      {children}
    </Sheet>
  )
}
