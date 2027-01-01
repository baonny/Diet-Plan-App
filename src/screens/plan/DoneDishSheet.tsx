import { Undo2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useDoc } from '../../app/store'
import { addDays, isDay } from '../../core/dates'
import type { Dish, IsoDate, Outcome } from '../../core/types'
import { Button } from '../../ui/Button'
import { ChoiceChip } from '../../ui/ChoiceChip'
import { cx } from '../../ui/cx'
import { Field, fieldInput } from '../../ui/Field'
import { Sheet } from '../../ui/Sheet'
import { recipeName } from './dishOrder'
import { outcomeWords } from './planWords'

interface DoneDishSheetProps {
  /** The dish as it was when the sheet opened, so its words stay while the sheet closes. */
  dish: Dish
  outcome: Outcome
  open: boolean
  today: IsoDate
  onClose: () => void
  /** Called with the day the dish was really done on. */
  onDay: (on: IsoDate) => void
  onPutBack: () => void
}

/** A done dish: the way to say it happened on another day, and to put it back on the list. */
export function DoneDishSheet({
  dish,
  outcome,
  open,
  today,
  onClose,
  onDay,
  onPutBack,
}: DoneDishSheetProps) {
  const doc = useDoc()
  // As the date field has it: it can be empty, or have a year that is still being typed.
  const [date, setDate] = useState(outcome.on)
  const days = [
    { label: 'Today', on: today },
    { label: 'Yesterday', on: addDays(today, -1) },
  ]

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onDay(date)
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={recipeName(doc, dish.recipeId)}
      footer={
        <Button variant="secondary" icon={Undo2} className="w-full" onClick={onPutBack}>
          Put back on the list
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-ink-muted">{outcomeWords(doc, outcome, today)}</p>
        <fieldset data-autofocus tabIndex={-1} className="outline-none">
          <legend className="font-bold">Was it another day? Tap the day.</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {days.map(({ label, on }) => (
              <ChoiceChip
                key={on}
                type="radio"
                name="day"
                checked={outcome.on === on}
                onChange={() => onDay(on)}
              >
                {label}
              </ChoiceChip>
            ))}
          </div>
        </fieldset>
        <form onSubmit={save} className="flex flex-col gap-3">
          <Field label="Or pick a date">
            {(control) => (
              <input
                {...control}
                type="date"
                max={today}
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className={cx(fieldInput, 'min-h-12')}
              />
            )}
          </Field>
          <Button
            type="submit"
            variant="secondary"
            className="self-start"
            disabled={!isDay(date) || date > today}
            disabledReason="Pick a day up to today."
          >
            Use this date
          </Button>
        </form>
      </div>
    </Sheet>
  )
}
