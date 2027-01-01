import {
  ArrowLeftRight,
  CookingPot,
  Refrigerator,
  Store,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { useDoc } from '../../app/store'
import { leftoverSources, swapChoices } from '../../core/dishes'
import { live } from '../../core/doc'
import { byName } from '../../core/proteins'
import type { Dish, Id, IsoDate, Recipe } from '../../core/types'
import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'
import { TextField } from '../../ui/TextField'
import { choiceRow } from './choiceRow'
import { recipeName } from './dishOrder'
import { LeftoversForm } from './LeftoversForm'
import { RecipeChoices } from './RecipeChoices'
import { useStepFocus } from './useStepFocus'

type Step = 'menu' | 'leftovers' | 'ateOut' | 'instead' | 'swap'

/** The choices that ask one more question. `hint` says what the choice does to the plan. */
const CHOICES: { step: Exclude<Step, 'menu'>; icon: LucideIcon; label: string; hint: string }[] = [
  {
    step: 'leftovers',
    icon: Refrigerator,
    label: 'Had leftovers instead',
    hint: 'The day counts as done',
  },
  { step: 'ateOut', icon: Store, label: 'Ate out or takeout', hint: 'Or skipped dinner' },
  {
    step: 'instead',
    icon: CookingPot,
    label: 'Cooked something else',
    hint: 'The day counts as done',
  },
  {
    step: 'swap',
    icon: ArrowLeftRight,
    label: 'Swap for another recipe',
    hint: 'The new dish is still to cook',
  },
]

interface DishMenuSheetProps {
  /** The dish as it was when the sheet opened, so its words stay while the sheet closes. */
  dish: Dish
  open: boolean
  today: IsoDate
  onClose: () => void
  onLeftovers: (fromRecipeId: Id) => void
  /** `what` is what was eaten instead, and may be empty. */
  onAteOut: (what: string) => void
  onCookedInstead: (recipe: Recipe) => void
  onSwap: (recipe: Recipe) => void
  onTakeOff: () => void
}

/**
 * Everything that can become of a dish that waits to be cooked, other than cooking it. It
 * starts as a short menu; each choice but the last then asks its one question in the same sheet.
 */
export function DishMenuSheet({
  dish,
  open,
  today,
  onClose,
  onLeftovers,
  onAteOut,
  onCookedInstead,
  onSwap,
  onTakeOff,
}: DishMenuSheetProps) {
  const doc = useDoc()
  const formId = useId()
  const [step, setStep] = useState<Step>('menu')
  const body = useStepFocus(step)
  const name = recipeName(doc, dish.recipeId)

  function ateOut(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const what = new FormData(event.currentTarget).get('what')
    onAteOut(typeof what === 'string' ? what : '')
  }

  /** The footer of every step after the menu: the way back, and the step's own button if any. */
  const footer = (main?: ReactNode) => (
    <div className="flex gap-2">
      <Button variant="secondary" onClick={() => setStep('menu')}>
        Back
      </Button>
      {main}
    </div>
  )
  // The button sits outside the form, in the sheet's footer, and still sends it.
  const send = (label: string) => (
    <Button type="submit" form={formId} className="flex-1">
      {label}
    </Button>
  )

  function parts(): { title: string; content: ReactNode; footer?: ReactNode } {
    switch (step) {
      case 'menu':
        return {
          title: name,
          content: (
            <ul role="list" className="flex flex-col gap-1">
              {CHOICES.map(({ step: next, icon, label, hint }, index) => (
                <li key={next}>
                  <MenuRow
                    icon={icon}
                    label={label}
                    hint={hint}
                    autoFocus={index === 0}
                    onClick={() => setStep(next)}
                  />
                </li>
              ))}
              <li>
                <MenuRow
                  icon={Trash2}
                  label="Take off the plan"
                  hint="Frees the day for another dish"
                  onClick={onTakeOff}
                />
              </li>
            </ul>
          ),
        }
      case 'leftovers':
        return {
          title: `Had leftovers instead of ${name}?`,
          content: <LeftoversForm id={formId} today={today} onSwap={onLeftovers} />,
          footer: footer(leftoverSources(doc).length > 0 && send('Swap for leftovers')),
        }
      case 'ateOut':
        return {
          title: `Ate out instead of ${name}?`,
          content: (
            <form id={formId} onSubmit={ateOut} className="flex flex-col gap-4">
              <p data-autofocus tabIndex={-1} className="text-ink-muted outline-none">
                The dish comes off the list and the day counts as done.
              </p>
              <TextField
                label="What did you eat?"
                hint="You can leave this empty."
                name="what"
                autoComplete="off"
              />
            </form>
          ),
          footer: footer(send('Save')),
        }
      case 'instead':
        return {
          title: 'Cooked something else',
          content: (
            <RecipeChoices
              question={`What did you cook instead of ${name}?`}
              recipes={live(doc.recipes)
                .filter((recipe) => recipe.id !== dish.recipeId)
                .toSorted(byName)}
              none="No other recipes yet."
              today={today}
              onChoose={onCookedInstead}
            />
          ),
          footer: footer(),
        }
      case 'swap':
        return {
          title: `Swap ${name}`,
          content: (
            <RecipeChoices
              question="Pick the recipe that takes its place on the plan."
              recipes={swapChoices(doc, dish)}
              none="No other recipes for this protein yet."
              today={today}
              onChoose={onSwap}
            />
          ),
          footer: footer(),
        }
    }
  }
  const shown = parts()

  return (
    <Sheet open={open} onClose={onClose} title={shown.title} footer={shown.footer}>
      <div ref={body}>{shown.content}</div>
    </Sheet>
  )
}

interface MenuRowProps {
  icon: LucideIcon
  label: string
  /** A quiet second line under the label: what the choice does. */
  hint: string
  autoFocus?: boolean
  onClick: () => void
}

function MenuRow({ icon: Icon, label, hint, autoFocus = false, onClick }: MenuRowProps) {
  return (
    <button
      type="button"
      data-autofocus={autoFocus || undefined}
      onClick={onClick}
      className={choiceRow}
    >
      <Icon aria-hidden className="size-6 shrink-0 text-primary" />
      <span className="flex min-w-0 flex-col">
        <span className="font-bold">{label}</span>
        <span className="text-sm text-ink-muted">{hint}</span>
      </span>
    </button>
  )
}
