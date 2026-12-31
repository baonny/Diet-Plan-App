import { useId, useRef, useState } from 'react'
import { useDispatch, useDoc } from '../../app/store'
import { renameProtein } from '../../core/proteins'
import type { Protein } from '../../core/types'
import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'
import { TextField } from '../../ui/TextField'
import { useToast } from '../../ui/useToast'
import { proteinNameError } from './selectors'

interface RenameProteinSheetProps {
  /** The protein to rename. The sheet is open while there is one. */
  protein: Protein | null
  onClose: () => void
}

export function RenameProteinSheet({ protein, onClose }: RenameProteinSheetProps) {
  const formId = useId()

  return (
    <Sheet
      open={protein !== null}
      onClose={onClose}
      title={protein === null ? '' : `Rename ${protein.name}`}
      footer={
        // Outside the form on the page, so it is tied to it by id: Enter in the field saves too.
        <Button type="submit" form={formId} className="w-full">
          Save name
        </Button>
      }
    >
      {protein !== null && <RenameForm id={formId} protein={protein} onDone={onClose} />}
    </Sheet>
  )
}

/** Starts afresh from the protein's name each time the sheet opens. */
function RenameForm({ id, protein, onDone }: { id: string; protein: Protein; onDone: () => void }) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  const nameInput = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(protein.name)
  const [error, setError] = useState<string>()

  function save() {
    const problem = proteinNameError(doc, name, protein.id)
    if (problem !== undefined) {
      setError(problem)
      nameInput.current?.focus()
      return
    }

    const newName = name.trim()
    if (newName !== protein.name) {
      const undo = dispatch(renameProtein(protein.id, newName))
      toast({
        message: `${protein.name} renamed to ${newName}`,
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
