import { ClipboardPaste, Plus, Trash2 } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import type { IngredientDraft } from '../../core/recipes'
import type { Id } from '../../core/types'
import { Button } from '../../ui/Button'
import { cx } from '../../ui/cx'
import { Field, fieldInput } from '../../ui/Field'
import { IconButton } from '../../ui/IconButton'
import { useToast } from '../../ui/useToast'
import { toRow, type IngredientRow } from './formDraft'
import { PasteIngredientsSheet } from './PasteIngredientsSheet'
import { useFocusAfterRender } from './useFocusAfterRender'
import { countOf } from './words'

interface IngredientsFieldProps {
  rows: IngredientRow[]
  /** Changes the rows. It takes a function, so a late Undo works on the rows as they are by then. */
  onChange: (change: (rows: IngredientRow[]) => IngredientRow[]) => void
}

// Amount, ingredient, remove button: the same columns for the labels and for every row.
const columns = 'grid grid-cols-[6rem_minmax(0,1fr)_2.75rem] gap-2'

/** Runs `action` for the Enter key, unless Enter is finishing a word in an input method. */
function onEnter(event: KeyboardEvent, action: () => void) {
  // Safari reports the Enter that picks a word as key 229 instead of marking it as composing.
  if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return
  event.preventDefault()
  action()
}

/** The recipe's ingredients as rows that can be typed, added one by one, pasted and removed. */
export function IngredientsField({ rows, onChange }: IngredientsFieldProps) {
  const toast = useToast()
  const baseId = useId()
  const focusAfterRender = useFocusAfterRender()
  const [pasting, setPasting] = useState(false)
  const addButtonId = `${baseId}-add`
  const boxId = (rowId: Id, box: 'amount' | 'name' | 'remove') => `${baseId}-${rowId}-${box}`

  function edit(rowId: Id, change: Partial<IngredientDraft>) {
    onChange((current) => current.map((row) => (row.id === rowId ? { ...row, ...change } : row)))
  }

  /** Adds an empty row under the given one, or at the end, and puts the cursor in it. */
  function addRow(underId?: Id) {
    const added = toRow({ amount: '', name: '' })
    onChange((current) => {
      const index = current.findIndex((row) => row.id === underId)
      return current.toSpliced(index < 0 ? current.length : index + 1, 0, added)
    })
    focusAfterRender(boxId(added.id, 'amount'))
  }

  function remove(row: IngredientRow, neighbour: IngredientRow | undefined) {
    // The focus moves to the row that takes this one's place, or to the button that adds a row.
    focusAfterRender(neighbour ? boxId(neighbour.id, 'remove') : addButtonId)
    onChange((current) => current.filter((other) => other.id !== row.id))
  }

  function addPasted(found: IngredientDraft[]) {
    const added = found.map(toRow)
    const addedIds = new Set(added.map((row) => row.id))
    onChange((current) => [...current, ...added])
    setPasting(false)
    toast({
      message: `${countOf(added.length, 'ingredient')} added`,
      tone: 'success',
      action: {
        label: 'Undo',
        onAction: () => onChange((current) => current.filter((row) => !addedIds.has(row.id))),
      },
    })
  }

  return (
    <Field label="Ingredients (optional)">
      {(control) => (
        <div {...control} role="group" aria-label="Ingredients" className="flex flex-col gap-2">
          {rows.length > 0 && (
            <div aria-hidden className={cx(columns, 'text-sm text-ink-muted')}>
              <span>Amount</span>
              <span>Ingredient</span>
            </div>
          )}

          {rows.map((row, index) => (
            <div key={row.id} className={cx(columns, 'items-center')}>
              <input
                id={boxId(row.id, 'amount')}
                aria-label={`Amount for ingredient ${index + 1}`}
                maxLength={40}
                autoComplete="off"
                enterKeyHint="next"
                value={row.amount}
                onChange={(event) => edit(row.id, { amount: event.target.value })}
                onKeyDown={(event) =>
                  onEnter(event, () => document.getElementById(boxId(row.id, 'name'))?.focus())
                }
                className={cx(fieldInput, 'min-h-12')}
              />
              <input
                id={boxId(row.id, 'name')}
                aria-label={`Ingredient ${index + 1}`}
                maxLength={80}
                autoComplete="off"
                enterKeyHint="next"
                value={row.name}
                onChange={(event) => edit(row.id, { name: event.target.value })}
                onKeyDown={(event) => onEnter(event, () => addRow(row.id))}
                className={cx(fieldInput, 'min-h-12')}
              />
              <IconButton
                id={boxId(row.id, 'remove')}
                icon={Trash2}
                aria-label={`Remove ingredient ${index + 1}`}
                onClick={() => remove(row, rows[index + 1] ?? rows[index - 1])}
              />
            </div>
          ))}

          <div className="flex flex-wrap gap-2">
            <Button id={addButtonId} variant="secondary" icon={Plus} onClick={() => addRow()}>
              Add ingredient
            </Button>
            <Button variant="secondary" icon={ClipboardPaste} onClick={() => setPasting(true)}>
              Paste a list
            </Button>
          </div>

          <PasteIngredientsSheet
            open={pasting}
            onClose={() => setPasting(false)}
            onAdd={addPasted}
          />
        </div>
      )}
    </Field>
  )
}
