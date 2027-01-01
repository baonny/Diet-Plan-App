import { CookingPot, Trash2, Utensils } from 'lucide-react'
import { motion } from 'motion/react'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useDispatch, useDoc } from '../../app/store'
import { formatDay } from '../../core/dates'
import {
  ateOut,
  clearOutcome,
  cookedInFreePlace,
  cookedInstead,
  freeGroups,
  markCooked,
  setOutcomeDay,
  swapDish,
  swapForLeftovers,
} from '../../core/dishes'
import { live } from '../../core/doc'
import { clearLeftDishes, hasEnded, takeOffPlan } from '../../core/plans'
import type { Command, Dish, Id, IsoDate, Plan } from '../../core/types'
import { Button } from '../../ui/Button'
import { ButtonLink } from '../../ui/ButtonLink'
import { Card } from '../../ui/Card'
import { EmptyState } from '../../ui/EmptyState'
import { transitions } from '../../ui/motion'
import { Section } from '../../ui/Section'
import { useToast } from '../../ui/useToast'
import { afterDialogCloses } from '../shared/afterDialogCloses'
import { CookedElseSheet } from './CookedElseSheet'
import { DishMenuSheet } from './DishMenuSheet'
import { DishRow } from './DishRow'
import { placeOf, recipeName, type Place } from './dishOrder'
import { DoneDishSheet } from './DoneDishSheet'
import { countOf } from './planWords'
import { useHeldLists } from './useHeldLists'

function focusRow(dishId: Id) {
  const row = `[data-dish="${CSS.escape(dishId)}"]`
  document.querySelector<HTMLElement>(`${row} :is(input, a, button)`)?.focus()
}

/** A sheet that is open, or was last. `opened` tells one opening from the next. */
interface Asked<T> {
  about: T
  opened: number
}

/** The "To cook" and "Done" lists of a plan, and everything that can become of a dish. */
export function DishLists({ plan, today }: { plan: Plan; today: IsoDate }) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  const toCookHeading = useRef<HTMLHeadingElement>(null)
  const doneHeading = useRef<HTMLHeadingElement>(null)
  // A row that leaves its list while it has the keyboard focus hands the focus on.
  const { sorted, shown, arrived, hold } = useHeldLists(plan.id, (focus) => {
    if (focus === 'toCook') toCookHeading.current?.focus()
    else if (focus === 'done') doneHeading.current?.focus()
    else if (focus !== null) focusRow(focus.id)
  })
  // The sheet that is shown: for one dish as it was when its sheet opened, or for the whole
  // plan ("Cooked something else"). Kept while the sheet closes, so its words stay.
  const [asked, setAsked] = useState<Asked<Dish | 'plan'> | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const nothingChosen = sorted.toCook.length + sorted.done.length === 0
  const canCookElse =
    live(doc.recipes).length > 0 && sorted.toCook.length + freeGroups(doc, plan.id).length > 0
  const canClear = hasEnded(plan, today) && sorted.toCook.length > 0

  function ask(about: Dish | 'plan') {
    // A new sheet for every opening, so each starts at its first step.
    setAsked({ about, opened: (asked?.opened ?? 0) + 1 })
    setSheetOpen(true)
  }

  /** Changes a dish and says so, with a way to take it back. The rows wait before they move. */
  function change(command: Command, message: string, tone?: 'success') {
    hold()
    const undo = dispatch(command)
    const takeBack = () => {
      hold()
      undo()
    }
    toast({ message, tone, action: { label: 'Undo', onAction: takeBack } })
  }

  /** The same for a change made in the sheet, which closes. */
  function answer(command: Command, message: string, tone?: 'success') {
    // A second press while the sheet closes must not do it again.
    if (!sheetOpen) return
    setSheetOpen(false)
    change(command, message, tone)
  }

  function takeOff(dish: Dish) {
    if (!sheetOpen) return
    const rows = shown.toCook
    const at = rows.findIndex((row) => row.id === dish.id)
    const heir = rows[at + 1] ?? rows[at - 1]
    // The row goes, and its button with it: the focus moves to the row next to it.
    afterDialogCloses(() => (heir === undefined ? focusList() : focusRow(heir.id)))
    answer(takeOffPlan(dish.id), `${recipeName(doc, dish.recipeId)} taken off the plan`)
  }

  function clearLeft() {
    const left = sorted.toCook.length
    // Done at once, so the rows and this button are gone before the focus moves.
    const undo = flushSync(() => dispatch(clearLeftDishes(plan.id)))
    toast({
      message: `${countOf(left, 'dish', 'dishes')} taken off the plan`,
      action: { label: 'Undo', onAction: undo },
    })
    focusList()
  }

  function focusList() {
    const heading = toCookHeading.current ?? doneHeading.current
    heading?.focus()
  }

  const rows = (place: Place) => (
    // The role keeps it a list for VoiceOver, which drops a list that has no bullets.
    <ul role="list" className="flex flex-col gap-2">
      {shown[place].map((dish) => {
        const name = recipeName(doc, dish.recipeId)
        return (
          <DishRow
            key={dish.id}
            dish={dish}
            leaving={placeOf(dish) !== place}
            inFront={arrived.includes(dish.id)}
            today={today}
            onCooked={() => change(markCooked(dish.id), `${name} cooked`, 'success')}
            onPutBack={() => change(clearOutcome(dish.id), `${name} is back on the list`)}
            onMore={() => ask(dish)}
          />
        )
      })}
    </ul>
  )

  return (
    <>
      {(shown.toCook.length > 0 || nothingChosen) && (
        <motion.div layout="position" transition={transitions.rowMove}>
          <Section
            title="To cook"
            headingRef={toCookHeading}
            count={nothingChosen ? undefined : sorted.toCook.length}
          >
            {nothingChosen ? (
              <Card>
                <EmptyState
                  icon={Utensils}
                  title="Nothing chosen yet."
                  text="Choose a dish for each day, then tick them off here as you cook."
                  action={<ButtonLink to={`/plans/${plan.id}/pick`}>Choose your food</ButtonLink>}
                />
              </Card>
            ) : (
              <>
                {/* The tick box has no words of its own. Help until the first dish is ever
                    ticked off, on any plan. */}
                {!Object.values(doc.dishes).some((dish) => dish.outcome !== null) && (
                  <p className="text-sm text-ink-muted">Tick a dish once you&apos;ve cooked it.</p>
                )}
                {rows('toCook')}
              </>
            )}
          </Section>
        </motion.div>
      )}
      {(canCookElse || canClear) && (
        <motion.div
          layout="position"
          transition={transitions.rowMove}
          className="flex flex-wrap gap-2"
        >
          {canCookElse && (
            <Button variant="secondary" icon={CookingPot} onClick={() => ask('plan')}>
              Cooked something else
            </Button>
          )}
          {canClear && (
            <Button variant="ghost-danger" icon={Trash2} onClick={clearLeft}>
              Take the rest off the plan
            </Button>
          )}
        </motion.div>
      )}
      {shown.done.length > 0 && (
        <motion.div layout="position" transition={transitions.rowMove}>
          <Section title="Done" headingRef={doneHeading} count={sorted.done.length}>
            {rows('done')}
          </Section>
        </motion.div>
      )}
      {asked !== null && (
        <AskedSheet
          key={asked.opened}
          about={asked.about}
          plan={plan}
          waiting={sorted.toCook}
          open={sheetOpen}
          today={today}
          onClose={() => setSheetOpen(false)}
          onAnswer={answer}
          onTakeOff={takeOff}
        />
      )}
    </>
  )
}

interface AskedSheetProps {
  about: Dish | 'plan'
  plan: Plan
  waiting: Dish[]
  open: boolean
  today: IsoDate
  onClose: () => void
  /** Makes the change, closes the sheet and says what was done. */
  onAnswer: (command: Command, message: string, tone?: 'success') => void
  onTakeOff: (dish: Dish) => void
}

/** The sheet for what was asked about: a dish to cook, a done dish, or the plan as a whole. */
function AskedSheet({
  about,
  plan,
  waiting,
  open,
  today,
  onClose,
  onAnswer,
  onTakeOff,
}: AskedSheetProps) {
  const doc = useDoc()
  const nameOf = (recipeId: Id) => recipeName(doc, recipeId)

  if (about === 'plan') {
    return (
      <CookedElseSheet
        plan={plan}
        waiting={waiting}
        open={open}
        today={today}
        onClose={onClose}
        onInstead={(dish, recipe) =>
          onAnswer(
            cookedInstead(dish.id, recipe.id),
            `${recipe.name} cooked in place of ${nameOf(dish.recipeId)}`,
            'success',
          )
        }
        onFreeDay={(group, recipe) =>
          onAnswer(
            cookedInFreePlace(plan.id, group.id, recipe.id),
            `${recipe.name} cooked`,
            'success',
          )
        }
      />
    )
  }

  const dish = about
  const name = nameOf(dish.recipeId)

  if (dish.outcome !== null) {
    const { outcome } = dish
    return (
      <DoneDishSheet
        dish={dish}
        outcome={outcome}
        open={open}
        today={today}
        onClose={onClose}
        onDay={(on) => {
          if (on === outcome.on) return onClose()
          const day = on === today ? 'today' : formatDay(on)
          onAnswer(setOutcomeDay(dish.id, on), `${name} moved to ${day}`)
        }}
        onPutBack={() => onAnswer(clearOutcome(dish.id), `${name} is back on the list`)}
      />
    )
  }

  return (
    <DishMenuSheet
      dish={dish}
      open={open}
      today={today}
      onClose={onClose}
      onLeftovers={(fromRecipeId) =>
        onAnswer(swapForLeftovers(dish.id, fromRecipeId), `Swapped ${name} for leftovers`)
      }
      onAteOut={(what) => onAnswer(ateOut(dish.id, what), `Ate out instead of ${name}`)}
      onCookedInstead={(recipe) =>
        onAnswer(
          cookedInstead(dish.id, recipe.id),
          `${recipe.name} cooked in place of ${name}`,
          'success',
        )
      }
      onSwap={(recipe) =>
        onAnswer(swapDish(dish.id, recipe.id), `Swapped ${name} for ${recipe.name}`)
      }
      onTakeOff={() => onTakeOff(dish)}
    />
  )
}
