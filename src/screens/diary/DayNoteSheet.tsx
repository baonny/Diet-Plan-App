import { Frown, Meh, Smile } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { useDispatch, useDoc } from '../../app/store'
import { useToday } from '../../app/today'
import { dayNotes, diary, mealLabel, updateDay, type DayNotes } from '../../core/diary'
import type { IsoDate } from '../../core/types'
import { Button } from '../../ui/Button'
import { ChoiceChip } from '../../ui/ChoiceChip'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Sheet } from '../../ui/Sheet'
import { TextArea } from '../../ui/TextArea'
import { TextField } from '../../ui/TextField'
import { useToast } from '../../ui/useToast'
import { afterDialogCloses } from '../shared/afterDialogCloses'
import { dayTitle, FEELINGS, notesChanged } from './words'

export interface DayNoteSheetProps {
  /** The day to write about. Keep it set while the sheet closes, so its title does not change. */
  date: IsoDate
  open: boolean
  onClose: () => void
}

const feelingIcons = { good: Smile, 'so-so': Meh, bad: Frown }

/**
 * Everything about one day: the dinner, and what the person writes down about it. All of it
 * is optional, and nothing is saved until Save is pressed. Closing it with something typed
 * and not saved asks first.
 */
export function DayNoteSheet({ date, open, onClose }: DayNoteSheetProps) {
  const today = useToday()
  const formId = useId()
  // True while what is typed differs from what is saved. The form says so as it is typed in.
  const [changed, setChanged] = useState(false)
  const [asking, setAsking] = useState(false)

  function close() {
    setChanged(false)
    setAsking(false)
    onClose()
  }

  function askOrClose() {
    // Esc pressed again and again makes the browser close the sheet by itself. There is then
    // nothing left to keep editing, so it closes without asking, and takes the question along.
    const shut = document.getElementById(formId)?.closest('dialog')?.open === false
    if (changed && !shut) setAsking(true)
    else close()
  }

  function discardChanges() {
    // A second press while the question closes must not close the sheet twice.
    if (!asking) return
    setAsking(false)
    // One after the other: the focus can only go back to the page once the question has gone.
    afterDialogCloses(close)
  }

  return (
    <>
      <Sheet
        open={open}
        onClose={askOrClose}
        title={dayTitle(date, today)}
        footer={
          // The button sits outside the form, in the sheet's footer, and still sends it.
          <Button type="submit" form={formId} className="w-full">
            Save
          </Button>
        }
      >
        {/* The sheet draws this anew each time it opens, so it always starts from what is saved. */}
        <DayNoteForm key={date} id={formId} date={date} onChanged={setChanged} onSaved={close} />
      </Sheet>

      <ConfirmDialog
        open={asking}
        title="Discard your changes?"
        cancelLabel="Keep editing"
        confirmLabel="Discard changes"
        destructive
        onCancel={() => setAsking(false)}
        onConfirm={discardChanges}
      >
        What you wrote about this day has not been saved.
      </ConfirmDialog>
    </>
  )
}

interface DayNoteFormProps {
  id: string
  date: IsoDate
  /** Told after each change whether what is typed now differs from what is saved. */
  onChanged: (changed: boolean) => void
  onSaved: () => void
}

function DayNoteForm({ id, date, onChanged, onSaved }: DayNoteFormProps) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  // What was saved when the sheet opened: what is typed is held against it.
  const [saved] = useState(() => dayNotes(doc, date))
  const [notes, setNotes] = useState(saved)
  const meals = diary(doc, date, date).flatMap((day) => day.meals)

  function change(part: Partial<DayNotes>) {
    const next = { ...notes, ...part }
    setNotes(next)
    onChanged(notesChanged(saved, next))
  }

  function save(event: FormEvent) {
    event.preventDefault()
    const undo = dispatch(updateDay(date, notes))
    if (notesChanged(saved, notes)) {
      toast({
        message: 'Saved to your diary',
        tone: 'success',
        action: { label: 'Undo', onAction: undo },
      })
    }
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
