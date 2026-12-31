import { Utensils } from 'lucide-react'
import { motion } from 'motion/react'
import { useRef, useState } from 'react'
import { useDispatch, useDoc } from '../../app/store'
import { clearOutcome, markCooked, swapForLeftovers } from '../../core/dishes'
import type { Command, Dish, Id, IsoDate, Plan } from '../../core/types'
import { ButtonLink } from '../../ui/ButtonLink'
import { Card } from '../../ui/Card'
import { EmptyState } from '../../ui/EmptyState'
import { Section } from '../../ui/Section'
import { useToast } from '../../ui/useToast'
import { DishRow } from './DishRow'
import { placeOf, recipeName, type Place } from './dishOrder'
import { glide } from './glide'
import { LeftoversSheet } from './LeftoversSheet'
import { useHeldLists } from './useHeldLists'

function focusRow(dishId: Id) {
  const row = `[data-dish="${CSS.escape(dishId)}"]`
  document.querySelector<HTMLElement>(`${row} :is(input, a, button)`)?.focus()
}

/** Section keeps its heading to itself, so it is looked up and made able to take the focus. */
function focusHeading(section: HTMLElement | null) {
  const heading = section?.querySelector('h2')
  if (heading == null) return
  heading.tabIndex = -1
  heading.focus()
}

/** The "To cook" and "Done" lists of a plan, and the ways to move a dish between them. */
export function DishLists({ plan, today }: { plan: Plan; today: IsoDate }) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  const toCookSection = useRef<HTMLDivElement>(null)
  const doneSection = useRef<HTMLDivElement>(null)
  // A row that leaves its list while it has the keyboard focus hands the focus on.
  const { sorted, shown, arrived, hold } = useHeldLists(plan.id, (focus) => {
    if (focus === 'toCook') focusHeading(toCookSection.current)
    else if (focus === 'done') focusHeading(doneSection.current)
    else if (focus !== null) focusRow(focus.id)
  })
  // The dish the leftovers sheet asks about. Kept while the sheet closes, so its title stays.
  const [swapping, setSwapping] = useState<Dish | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const nothingChosen = sorted.toCook.length + sorted.done.length === 0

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

  function swap(fromRecipeId: Id) {
    // A second press while the sheet closes must not swap again.
    if (swapping === null || !sheetOpen) return
    setSheetOpen(false)
    change(
      swapForLeftovers(swapping.id, fromRecipeId),
      `Swapped ${recipeName(doc, swapping.recipeId)} for leftovers`,
    )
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
            onLeftovers={() => {
              setSwapping(dish)
              setSheetOpen(true)
            }}
          />
        )
      })}
    </ul>
  )

  return (
    <>
      {(shown.toCook.length > 0 || nothingChosen) && (
        <motion.div ref={toCookSection} layout="position" transition={glide}>
          <Section title="To cook" count={nothingChosen ? undefined : sorted.toCook.length}>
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
              rows('toCook')
            )}
          </Section>
        </motion.div>
      )}
      {shown.done.length > 0 && (
        <motion.div ref={doneSection} layout="position" transition={glide}>
          <Section title="Done" count={sorted.done.length}>
            {rows('done')}
          </Section>
        </motion.div>
      )}
      <LeftoversSheet
        dish={swapping}
        open={sheetOpen}
        today={today}
        onClose={() => setSheetOpen(false)}
        onSwap={swap}
      />
    </>
  )
}
