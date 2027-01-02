import { useId, useRef, useState } from 'react'
import { useDispatch } from '../../app/store'
import { renameShop } from '../../core/groceryHabits'
import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'
import { TextField } from '../../ui/TextField'
import { useToast } from '../../ui/useToast'

interface RenameShopSheetProps {
  /** The shop to rename. The sheet is open while there is one. */
  shop: string | null
  onClose: () => void
}

export function RenameShopSheet({ shop, onClose }: RenameShopSheetProps) {
  const formId = useId()

  return (
    <Sheet
      open={shop !== null}
      onClose={onClose}
      title={shop === null ? '' : `Rename ${shop}`}
      footer={
        // Outside the form on the page, so it is tied to it by id: Enter in the field saves too.
        <Button type="submit" form={formId} className="w-full">
          Save name
        </Button>
      }
    >
      {shop !== null && <RenameForm id={formId} shop={shop} onDone={onClose} />}
    </Sheet>
  )
}

/** Starts afresh from the shop's name each time the sheet opens. */
function RenameForm({ id, shop, onDone }: { id: string; shop: string; onDone: () => void }) {
  const dispatch = useDispatch()
  const toast = useToast()
  const nameInput = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(shop)
  const [error, setError] = useState<string>()

  function save() {
    const newName = name.trim()
    if (newName === '') {
      setError("Type the shop's name.")
      nameInput.current?.focus()
      return
    }
    if (newName !== shop) {
      const undo = dispatch(renameShop(shop, newName))
      toast({
        message: `${shop} renamed to ${newName}`,
        tone: 'success',
        action: { label: 'Undo', onAction: undo },
      })
    }
    onDone()
  }

  return (
    <form
      id={id}
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
    >
      <TextField
        ref={nameInput}
        label="Name"
        hint="The name of another shop of yours moves everything to that shop."
        data-autofocus
        maxLength={40}
        autoComplete="off"
        enterKeyHint="done"
        value={name}
        error={error}
        onChange={(event) => {
          setName(event.target.value)
          setError(undefined)
        }}
      />
    </form>
  )
}
