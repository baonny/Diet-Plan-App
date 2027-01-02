import { Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { useDispatch, useDoc } from '../../app/store'
import { groceryHabit, setUsualShop, setUsuallyAtHome, shops } from '../../core/groceryHabits'
import { Button } from '../../ui/Button'
import { Checkbox } from '../../ui/Checkbox'
import { ChoiceChip } from '../../ui/ChoiceChip'
import { cx } from '../../ui/cx'
import { Field, fieldInput } from '../../ui/Field'
import { Sheet } from '../../ui/Sheet'

interface HabitSheetProps {
  /** The ingredient. The sheet is open while there is one. */
  name: string | null
  /** False for something the person put on a list by hand: it is there to be bought. */
  canBeAtHome?: boolean
  onClose: () => void
}

/**
 * What the app remembers about an ingredient for every grocery list: the shop it is usually
 * bought at, and whether it is usually in the house. Each choice is saved as it is made.
 */
export function HabitSheet({ name, canBeAtHome = true, onClose }: HabitSheetProps) {
  return (
    <Sheet
      open={name !== null}
      onClose={onClose}
      title={name ?? ''}
      footer={
        <Button className="w-full" onClick={onClose}>
          Done
        </Button>
      }
    >
      {name !== null && <Habit name={name} canBeAtHome={canBeAtHome} />}
    </Sheet>
  )
}

function Habit({ name, canBeAtHome }: { name: string; canBeAtHome: boolean }) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const shopChoice = useId()
  const [newShop, setNewShop] = useState('')
  const { shop, usuallyAtHome } = groceryHabit(doc, name)

  function addShop() {
    if (newShop.trim() === '') return
    dispatch(setUsualShop(name, newShop))
    setNewShop('')
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div role="radiogroup" aria-labelledby={shopChoice} className="flex flex-col gap-2">
          <p id={shopChoice} className="text-sm font-bold">
            Usually bought at
          </p>
          <div className="flex flex-wrap gap-2">
            <ChoiceChip
              type="radio"
              name={shopChoice}
              checked={shop === null}
              onChange={() => dispatch(setUsualShop(name, null))}
            >
              Anywhere
            </ChoiceChip>
            {shops(doc).map((other) => (
              <ChoiceChip
                key={other}
                type="radio"
                name={shopChoice}
                checked={shop === other}
                onChange={() => dispatch(setUsualShop(name, other))}
              >
                {other}
              </ChoiceChip>
            ))}
          </div>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            addShop()
          }}
        >
          <Field
            label={shops(doc).length === 0 ? 'Add a shop' : 'Another shop'}
            hint="For example Costco. To buy is then grouped by shop."
          >
            {(control) => (
              <div className="flex items-center gap-2">
                <input
                  {...control}
                  maxLength={40}
                  autoComplete="off"
                  enterKeyHint="done"
                  value={newShop}
                  onChange={(event) => setNewShop(event.target.value)}
                  className={cx(fieldInput, 'min-h-12 min-w-0 flex-1')}
                />
                <Button type="submit" variant="secondary" icon={Plus}>
                  Add
                </Button>
              </div>
            )}
          </Field>
        </form>
      </div>

      {canBeAtHome && (
        <div className="flex flex-col gap-1">
          <Checkbox
            checked={usuallyAtHome}
            onChange={(event) => dispatch(setUsuallyAtHome(name, event.target.checked))}
          >
            <span className="font-bold">Usually at home</span>
          </Checkbox>
          <p className="text-sm text-ink-muted">
            Goes straight to Have at home on every list. Untick it there when you run out.
          </p>
        </div>
      )}
    </div>
  )
}
