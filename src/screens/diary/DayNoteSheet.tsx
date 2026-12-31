import { Frown, Meh, Smile } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { useDispatch, useDoc } from '../../app/store'
import { useToday } from '../../app/today'
import { dayNotes, diary, mealLabel, updateDay, type DayNotes } from '../../core/diary'
import type { IsoDate } from '../../core/types'
import { Button } from '../../ui/Button'
import { ChoiceChip } from '../../ui/ChoiceChip'
import { Sheet } from '../../ui/Sheet'
import { TextArea } from '../../ui/TextArea'
import { TextField } from '../../ui/TextField'
import { dayTitle, FEELINGS } from './words'

export interface DayNoteSheetProps {
  /** The day to write about. Keep it set while the sheet closes, so its title does not change. */
  date: IsoDate
  open: boolean
  onClose: () => void
}

const feelingIcons = { good: Smile, 'so-so': Meh, bad: Frown }

/**
 * Everything about one day: the dinner, and what the person writes down about it. All of it
 * is optional, and nothing is saved until Save is pressed.
 */
export function DayNoteSheet({ date, open, onClose }: DayNoteSheetProps) {
  const today = useToday()
  const formId = useId()

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={dayTitle(date, today)}
      footer={
        // The button sits outside the form, in the sheet's footer, and still sends it.
        <Button type="submit" form={formId} className="w-full">
          Save
        </Button>
      }
    >
      {/* The sheet draws this anew each time it opens, so it always starts from what is saved. */}
      <DayNoteForm key={date} id={formId} date={date} onSaved={onClose} />
    </Sheet>
  )
}

interface DayNoteFormProps {
  id: string
  date: IsoDate
  onSaved: () => void
}

function DayNoteForm({ id, date, onSaved }: DayNoteFormProps) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const [notes, setNotes] = useState(() => dayNotes(doc, date))
  const meals = diary(doc, date, date).flatMap((day) => day.meals)

  function change(part: Partial<DayNotes>) {
    setNotes((before) => ({ ...before, ...part }))
  }

  function save(event: FormEvent) {
    event.preventDefault()
    dispatch(updateDay(date, notes))
    onSaved()
  }

  return (
    <form id={id} onSubmit={save} className="flex flex-col gap-5">
      {meals.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-bold">Dinner, from your plan</h3>
          <ul role="list">
            {meals.map((meal) => (
              <li key={meal.dishId} className="text-lg font-bold wrap-anywhere">
                {mealLabel(meal)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <TextField
        label={meals.length > 0 ? 'Anything else you ate' : 'What you ate'}
        value={notes.ate ?? ''}
        onChange={(event) => change({ ate: event.target.value })}
        autoComplete="off"
        enterKeyHint="done"
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-2 text-sm font-bold">How you felt</legend>
        <div className="flex flex-wrap gap-2">
          {FEELINGS.map(({ value, label }) => {
            const Icon = feelingIcons[value]
            return (
              // A tick box, not a radio button: tapping the chosen feeling takes it away again.
              <ChoiceChip
                key={value}
                type="checkbox"
                checked={notes.feeling === value}
                onChange={(checked) => change({ feeling: checked ? value : null })}
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                {label}
              </ChoiceChip>
            )
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          <ChoiceChip
            type="checkbox"
            checked={notes.stomachAche}
            onChange={(stomachAche) => change({ stomachAche })}
          >
            Stomach ache
          </ChoiceChip>
          <ChoiceChip
            type="checkbox"
            checked={notes.bloating}
            onChange={(bloating) => change({ bloating })}
          >
            Bloating
          </ChoiceChip>
        </div>
      </fieldset>
      <TextArea
        label="Note"
        hint="Anything that may help you later, such as when it started."
        rows={3}
        value={notes.note ?? ''}
        onChange={(event) => change({ note: event.target.value })}
      />
    </form>
  )
}
