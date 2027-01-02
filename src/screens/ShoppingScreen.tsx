import { ChevronRight, Pencil, Plus } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useDispatch, useDoc } from '../app/store'
import { groceryKey } from '../core/grocery'
import {
  groceryHabit,
  groceryHabits,
  setUsuallyAtHome,
  shops,
  suggestedAtHome,
} from '../core/groceryHabits'
import type { GroceryHabit } from '../core/types'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { cx } from '../ui/cx'
import { Field, fieldInput } from '../ui/Field'
import { IconButton } from '../ui/IconButton'
import { PageHeader } from '../ui/PageHeader'
import { Section } from '../ui/Section'
import { useToast } from '../ui/useToast'
import { HabitSheet } from './groceries/HabitSheet'
import { RenameShopSheet } from './groceries/RenameShopSheet'
import { useFocusAfterRender } from './recipes/useFocusAfterRender'

interface HabitListProps {
  habits: GroceryHabit[]
  /** The quieter line under each name, if any. */
  note: (habit: GroceryHabit) => string | undefined
  onOpen: (habit: GroceryHabit) => void
}

/** Ingredients as rows. A tap opens what is set for one. */
function HabitList({ habits, note, onOpen }: HabitListProps) {
  return (
    // The role keeps it a list for VoiceOver, which drops a list without bullets.
    <ul role="list">
      {habits.map((habit) => (
        <li key={habit.id} className="border-b border-line last:border-b-0">
          <button
            type="button"
            onClick={() => onOpen(habit)}
            className="pressable flex min-h-12 w-full items-center gap-3 rounded-control py-2 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-bold wrap-anywhere">{habit.name}</span>
              {note(habit) !== undefined && (
                <span className="block text-sm wrap-anywhere text-ink-muted">{note(habit)}</span>
              )}
            </span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-muted" />
          </button>
        </li>
      ))}
    </ul>
  )
}

/** What is usually at home, and the shops the rest is bought at, for every grocery list. */
export function ShoppingScreen() {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  const focusAfterRender = useFocusAfterRender()
  const baseId = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  const [editing, setEditing] = useState<GroceryHabit | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const habits = groceryHabits(doc)
  const atHome = habits.filter((habit) => habit.usuallyAtHome)
  const suggestions = suggestedAtHome(doc)
  const suggestionId = (index: number) => `${baseId}-${index}`

  function add(newName: string) {
    const undo = dispatch(setUsuallyAtHome(newName, true))
    toast({
      // An ingredient that has a shop already keeps the spelling it was saved with.
      message: `${doc.groceryHabits[groceryKey(newName)]?.name ?? newName.trim()} is usually at home`,
      tone: 'success',
      action: { label: 'Undo', onAction: undo },
    })
  }

  function addTyped() {
    // The cursor stays in the field: for the next one, or to fix this one.
    nameInput.current?.focus()
    if (groceryKey(name) === '') return setError('Type what you usually have.')
    const same = atHome.find((habit) => habit.id === groceryKey(name))
    if (same !== undefined) return setError(`${same.name} is usually at home already.`)
    add(name)
    setName('')
  }

  function addSuggested(suggestion: string, index: number) {
    // Its button is about to go: the focus moves to the one that takes its place.
    if (suggestions.length === 1) nameInput.current?.focus()
    else focusAfterRender(suggestionId(Math.min(index, suggestions.length - 2)))
    add(suggestion)
  }

  function closeSheet() {
    setEditing(null)
    if (editing === null) return
    // Its row has gone from the list behind the sheet, so a toast says so and can bring it back.
    if (editing.usuallyAtHome && !groceryHabit(doc, editing.name).usuallyAtHome) {
      toast({
        message: `${editing.name} is no longer usually at home`,
        action: {
          label: 'Undo',
          onAction: () => dispatch(setUsuallyAtHome(editing.name, true)),
        },
      })
    }
  }

  return (
    <>
      <PageHeader title="Shops and usual items" back={{ to: '/groceries', label: 'Groceries' }} />
      <div className="flex flex-col gap-6">
        <Section title="Usually at home" count={atHome.length}>
          <Card className="flex flex-col gap-4">
            <p className="text-sm text-ink-muted">
              Things you always have, like salt. They go straight to Have at home on every new
              grocery list, so To buy shows only what you need.
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                addTyped()
              }}
            >
              <Field label="What you always have" error={error}>
                {(control) => (
                  <div className="flex items-center gap-2">
                    <input
                      {...control}
                      ref={nameInput}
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
                    <Button type="submit">Add</Button>
                  </div>
                )}
              </Field>
            </form>
            {suggestions.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-bold">Or pick from these:</p>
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
          {atHome.length === 0 ? (
            <p className="text-ink-muted">Nothing yet. Add what you always have, above.</p>
          ) : (
            <HabitList
              habits={atHome}
              note={(habit) => (habit.shop === null ? undefined : `Bought at ${habit.shop}`)}
              onOpen={setEditing}
            />
          )}
        </Section>

        <Section title="Shops" count={shops(doc).length}>
          {shops(doc).length === 0 && (
            <p className="text-ink-muted">
              No shops yet. On a grocery list, tap the three dots on an item to say where you buy
              it.
            </p>
          )}
          {shops(doc).map((shop) => (
            <div key={shop}>
              <div className="flex items-center gap-2">
                <h3 className="min-w-0 flex-1 text-sm font-extrabold wrap-anywhere text-primary">
                  {shop}
                </h3>
                <IconButton
                  icon={Pencil}
                  aria-label={`Rename ${shop}`}
                  onClick={() => setRenaming(shop)}
                />
              </div>
              <HabitList
                habits={habits.filter((habit) => habit.shop === shop)}
                note={(habit) => (habit.usuallyAtHome ? 'Usually at home' : undefined)}
                onOpen={setEditing}
              />
            </div>
          ))}
        </Section>
      </div>
      <HabitSheet name={editing?.name ?? null} onClose={closeSheet} />
      <RenameShopSheet shop={renaming} onClose={() => setRenaming(null)} />
    </>
  )
}
