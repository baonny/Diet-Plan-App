import { ClipboardPaste, GripVertical, Plus, Trash2 } from 'lucide-react'
import { Reorder, useDragControls } from 'motion/react'
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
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

// Move handle, amount, ingredient, remove button: the same columns for the labels and every row.
const columns = 'grid grid-cols-[2.25rem_5.5rem_minmax(0,1fr)_2.75rem] gap-2'

/** Runs `action` for the Enter key, unless Enter is finishing a word in an input method. */
function onEnter(event: KeyboardEvent, action: () => void) {
  // Safari reports the Enter that picks a word as key 229 instead of marking it as composing.
  if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return
  event.preventDefault()
  action()
}

interface RowProps {
  row: IngredientRow
  handleId: string
  position: number
  /** Moves the row one place up (-1) or down (1). */
  onStep: (by: -1 | 1) => void
  children: ReactNode
}

/** One row with a handle in front: drag it, or use the arrow keys on it, to move the row. */
function MovableRow({ row, handleId, position, onStep, children }: RowProps) {
  const drag = useDragControls()

  return (
    <Reorder.Item
      as="div"
      value={row}
      dragListener={false}
      dragControls={drag}
      className={cx(columns, 'relative items-center')}
    >
      <button
        id={handleId}
        type="button"
        aria-label={`Move ingredient ${position}: drag, or press the up or down arrow key`}
        title="Drag to move"
        onPointerDown={(event) => drag.start(event)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
          event.preventDefault()
          onStep(event.key === 'ArrowUp' ? -1 : 1)
        }}
        // No scrolling from the handle, so a finger that starts here drags the row.
        className="pressable flex min-h-12 cursor-grab touch-none items-center justify-center rounded-control text-ink-muted active:cursor-grabbing"
      >
        <GripVertical aria-hidden className="size-5" />
      </button>
      {children}
    </Reorder.Item>
  )
}

/** The recipe's ingredients as rows that can be typed, added one by one, pasted and removed. */
export function IngredientsField({ rows, onChange }: IngredientsFieldProps) {
  const toast = useToast()
  const baseId = useId()
  const focusAfterRender = useFocusAfterRender()
  const [pasting, setPasting] = useState(false)
  const addButtonId = `${baseId}-add`
  const boxId = (rowId: Id, box: 'move' | 'amount' | 'name' | 'remove') =>
    `${baseId}-${rowId}-${box}`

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

  function step(rowId: Id, by: -1 | 1) {
    onChange((current) => {
      const from = current.findIndex((row) => row.id === rowId)
      const to = from + by
      const moved = current[from]
      if (moved === undefined || to < 0 || to >= current.length) return current
      return current.toSpliced(from, 1).toSpliced(to, 0, moved)
    })
    focusAfterRender(boxId(rowId, 'move'))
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
              <span />
              <span>Amount</span>
              <span>Ingredient</span>
            </div>
          )}

          <Reorder.Group
            as="div"
            axis="y"
            values={rows}
            onReorder={(next: IngredientRow[]) => onChange(() => next)}
            className="flex flex-col gap-2"
          >
            {rows.map((row, index) => (
              <MovableRow
                key={row.id}
                row={row}
                handleId={boxId(row.id, 'move')}
                position={index + 1}
                onStep={(by) => step(row.id, by)}
              >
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
              </MovableRow>
            ))}
          </Reorder.Group>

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
