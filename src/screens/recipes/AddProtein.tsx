import { Plus } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useDispatch, useDoc } from '../../app/store'
import { addProtein, suggestedProteins } from '../../core/proteins'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { cx } from '../../ui/cx'
import { Field, fieldInput } from '../../ui/Field'
import { useToast } from '../../ui/useToast'
import { bringsProteinBack, proteinNameError } from './selectors'
import { useFocusAfterRender } from './useFocusAfterRender'

/** Adds a protein by a typed name, or one of the ready-made ones with a single tap. */
export function AddProtein() {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  const focusAfterRender = useFocusAfterRender()
  const baseId = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  const suggestions = suggestedProteins(doc)
  const suggestionId = (index: number) => `${baseId}-${index}`

  function add(newName: string) {
    const cameBack = bringsProteinBack(doc, newName)
    const undo = dispatch(addProtein(newName))
    toast({
      message: `${newName.trim()} ${cameBack ? 'is back' : 'added'}`,
      tone: 'success',
      action: { label: 'Undo', onAction: undo },
    })
  }

  function addTyped() {
    const problem = proteinNameError(doc, name)
    setError(problem)
    if (problem === undefined) {
      add(name)
      setName('')
    }
    // The cursor stays in the field: for the next protein, or to fix this one.
    nameInput.current?.focus()
  }

  function addSuggested(suggestion: string, index: number) {
    // Its button is about to go: the focus moves to the one that takes its place.
    if (suggestions.length === 1) nameInput.current?.focus()
    else focusAfterRender(suggestionId(Math.min(index, suggestions.length - 2)))
    add(suggestion)
  }

  return (
    <Card className="flex flex-col gap-4">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          addTyped()
        }}
      >
        <Field label="Name" error={error}>
          {(control) => (
            <div className="flex items-center gap-2">
              <input
                {...control}
                ref={nameInput}
                maxLength={40}
                autoComplete="off"
                enterKeyHint="done"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  setError(undefined)
                }}
                className={cx(fieldInput, 'min-h-12 min-w-0 flex-1')}
              />
              <Button type="submit">Add</Button>
            </div>
          )}
        </Field>
      </form>

      {suggestions.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-bold">Or pick one:</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((suggestion, index) => (
              <Button
                key={suggestion}
                id={suggestionId(index)}
                variant="secondary"
                icon={Plus}
                aria-label={`Add ${suggestion}`}
                onClick={() => addSuggested(suggestion, index)}
              >
                {suggestion}
              </Button>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}
