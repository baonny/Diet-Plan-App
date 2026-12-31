import { Plus } from 'lucide-react'
import { useState, type RefObject } from 'react'
import { useDispatch } from '../../app/store'
import { addGroceryItem } from '../../core/grocery'
import type { Id } from '../../core/types'
import { Button } from '../../ui/Button'
import { cx } from '../../ui/cx'
import { Field, fieldInput } from '../../ui/Field'
import { useToast } from '../../ui/useToast'
import { itemNameError, type GroceryRow } from './rows'

interface AddItemProps {
  planId: Id
  /** Everything on the list already, so nothing is put on it twice. */
  rows: GroceryRow[]
  inputRef: RefObject<HTMLInputElement | null>
}

/** Puts something of the person's own on the plan's list, such as milk. */
export function AddItem({ planId, rows, inputRef }: AddItemProps) {
  const dispatch = useDispatch()
  const toast = useToast()
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()

  function add() {
    const problem = itemNameError(rows, name)
    setError(problem)
    // The cursor stays in the field: for the next item, or to fix this one.
    inputRef.current?.focus()
    if (problem !== undefined) return
    const undo = dispatch(addGroceryItem(planId, name))
    toast({
      message: `${name.trim()} added`,
      tone: 'success',
      action: { label: 'Undo', onAction: undo },
    })
    setName('')
  }

  return (
    <form
      className="mb-4"
      onSubmit={(event) => {
        event.preventDefault()
        add()
      }}
    >
      <Field label="Add your own item" error={error}>
        {(control) => (
          <div className="flex items-center gap-2">
            <input
              {...control}
              ref={inputRef}
              maxLength={80}
              autoComplete="off"
              enterKeyHint="done"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setError(undefined)
              }}
              className={cx(fieldInput, 'min-h-12 min-w-0 flex-1')}
            />
            <Button type="submit" variant="secondary" icon={Plus}>
              Add
            </Button>
          </div>
        )}
      </Field>
    </form>
  )
}
