import { useState } from 'react'
import { parseIngredientLines, type IngredientDraft } from '../../core/recipes'
import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'
import { TextArea } from '../../ui/TextArea'
import { countOf } from './words'

interface PasteIngredientsSheetProps {
  open: boolean
  onClose: () => void
  onAdd: (ingredients: IngredientDraft[]) => void
}

/** Turns a pasted list into ingredients, and says how many it found before they are added. */
export function PasteIngredientsSheet({ open, onClose, onAdd }: PasteIngredientsSheetProps) {
  const [text, setText] = useState('')
  const found = parseIngredientLines(text)
  const count = countOf(found.length, 'ingredient')

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Paste a list"
      footer={
        <Button
          className="w-full"
          disabled={found.length === 0}
          disabledReason="Paste or type your ingredients first."
          onClick={() => {
            onAdd(found)
            setText('')
          }}
        >
          {found.length === 0 ? 'Add ingredients' : `Add ${count}`}
        </Button>
      }
    >
      <TextArea
        label="Your ingredients, one per line"
        data-autofocus
        rows={8}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <p aria-live="polite" className="mt-2 text-sm font-bold text-ink-muted">
        {found.length === 0 ? 'No ingredients found yet.' : `${count} found`}
      </p>
    </Sheet>
  )
}
