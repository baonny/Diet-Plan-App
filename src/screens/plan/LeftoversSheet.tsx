import { CookingPot } from 'lucide-react'
import { useId, type FormEvent } from 'react'
import { useDoc } from '../../app/store'
import { lastCooked, leftoverSources } from '../../core/dishes'
import type { Dish, Id, IsoDate, Recipe } from '../../core/types'
import { Button } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { Sheet } from '../../ui/Sheet'
import { recipeName } from './dishOrder'
import { cookedWords } from './planWords'

interface LeftoversSheetProps {
  /** The dish to swap. It stays set while the sheet closes, so the title does not change. */
  dish: Dish | null
  open: boolean
  today: IsoDate
  onClose: () => void
  onSwap: (fromRecipeId: Id) => void
}

/** Asks which cooked dish the leftovers came from, then swaps the dish for them. */
export function LeftoversSheet({ dish, open, today, onClose, onSwap }: LeftoversSheetProps) {
  const doc = useDoc()
  const formId = useId()
  const sources = leftoverSources(doc)
  const name = dish === null ? '' : recipeName(doc, dish.recipeId)

  function swap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const from = new FormData(event.currentTarget).get('from')
    if (typeof from === 'string') onSwap(from)
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Had leftovers instead of ${name}?`}
      footer={
        sources.length === 0 ? (
          <Button variant="secondary" className="w-full" data-autofocus onClick={onClose}>
            Close
          </Button>
        ) : (
          // The button sits outside the form, in the sheet's footer, and still sends it.
          <Button type="submit" form={formId} className="w-full">
            Swap for leftovers
          </Button>
        )
      }
    >
      {sources.length === 0 ? (
        <EmptyState
          icon={CookingPot}
          title="Nothing cooked yet"
          text="Leftovers come from a dish you've already cooked. Tick one off first."
        />
      ) : (
        <form id={formId} onSubmit={swap}>
          <fieldset className="flex flex-col gap-1">
            <legend className="pb-2 text-ink-muted">Which dish were the leftovers from?</legend>
            {sources.map((recipe, index) => (
              <SourceChoice
                key={recipe.id}
                recipe={recipe}
                cooked={lastCooked(doc, recipe.id)}
                today={today}
                first={index === 0}
              />
            ))}
          </fieldset>
        </form>
      )}
    </Sheet>
  )
}

interface SourceChoiceProps {
  recipe: Recipe
  cooked: IsoDate | null
  today: IsoDate
  /** The first choice starts out chosen and takes the focus when the sheet opens. */
  first: boolean
}

/** One cooked recipe to choose, as a radio button with its name and the day it was cooked. */
function SourceChoice({ recipe, cooked, today, first }: SourceChoiceProps) {
  return (
    <label className="group/choice pressable flex min-h-14 items-center gap-3 rounded-control px-3 py-2 ring-within has-checked:bg-primary-soft has-checked:text-on-primary-soft">
      <input
        type="radio"
        name="from"
        value={recipe.id}
        defaultChecked={first}
        data-autofocus={first || undefined}
        className="sr-only"
      />
      {/* Chosen is shown by the filled dot as well as by the colour. */}
      <span
        aria-hidden
        className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-edge bg-surface group-has-checked/choice:border-primary"
      >
        <span className="size-3 scale-0 rounded-full bg-primary transition-pop group-has-checked/choice:scale-100" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-bold wrap-anywhere">{recipe.name}</span>
        {cooked !== null && (
          <span className="text-sm text-ink-muted">{cookedWords(cooked, today)}</span>
        )}
      </span>
    </label>
  )
}
