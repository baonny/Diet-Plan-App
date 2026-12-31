import { useState } from 'react'
import { useDoc } from '../../app/store'
import { freeGroups } from '../../core/dishes'
import { live } from '../../core/doc'
import { groupLabel } from '../../core/plans'
import { byName, proteinName } from '../../core/proteins'
import type { Dish, Group, IsoDate, Plan, Recipe } from '../../core/types'
import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'
import { choiceRow } from './choiceRow'
import { recipeName } from './dishOrder'
import { RecipeChoices } from './RecipeChoices'
import { useStepFocus } from './useStepFocus'

interface CookedElseSheetProps {
  plan: Plan
  /** The dishes that wait to be cooked, in the order the plan lists them. */
  waiting: Dish[]
  open: boolean
  today: IsoDate
  onClose: () => void
  /** The recipe was cooked in place of a dish that waited. */
  onInstead: (dish: Dish, recipe: Recipe) => void
  /** The recipe was cooked on a day of the group that had no dish yet. */
  onFreeDay: (group: Group, recipe: Recipe) => void
}

/** "Cooked something else": asks what was cooked, then which dish or free day it takes. */
export function CookedElseSheet({
  plan,
  waiting,
  open,
  today,
  onClose,
  onInstead,
  onFreeDay,
}: CookedElseSheetProps) {
  const doc = useDoc()
  const [cooked, setCooked] = useState<Recipe | null>(null)
  const body = useStepFocus(cooked)
  const proteinOf = (dish: Dish) => {
    const recipe = doc.recipes[dish.recipeId]
    return recipe && proteinName(doc, recipe.mainProteinId)
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={cooked === null ? 'Cooked something else' : `${cooked.name}: in place of what?`}
      footer={
        cooked === null ? undefined : (
          <Button variant="secondary" onClick={() => setCooked(null)}>
            Back
          </Button>
        )
      }
    >
      <div ref={body}>
        {cooked === null ? (
          <RecipeChoices
            question="What did you cook?"
            recipes={live(doc.recipes).toSorted(byName)}
            none="No recipes yet."
            today={today}
            onChoose={setCooked}
          />
        ) : (
          <div className="flex flex-col gap-3">
            <p data-autofocus tabIndex={-1} className="text-ink-muted outline-none">
              Pick the dish you didn&apos;t cook, or a free day.
            </p>
            <ul role="list" className="flex flex-col gap-1">
              {waiting.map((dish) => (
                <li key={dish.id}>
                  <Place
                    name={recipeName(doc, dish.recipeId)}
                    detail={proteinOf(dish)}
                    onClick={() => onInstead(dish, cooked)}
                  />
                </li>
              ))}
              {freeGroups(doc, plan.id).map((group) => (
                <li key={group.id}>
                  <Place
                    name="A free day"
                    detail={groupLabel(doc, group)}
                    onClick={() => onFreeDay(group, cooked)}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Sheet>
  )
}

/** One thing the cooked recipe can take the place of. */
function Place({
  name,
  detail,
  onClick,
}: {
  name: string
  detail: string | undefined
  onClick: () => void
}) {
  return (
    <button type="button" onClick={onClick} className={choiceRow}>
      <span className="flex min-w-0 flex-col">
        <span className="font-bold wrap-anywhere">{name}</span>
        {detail !== undefined && <span className="text-sm text-ink-muted">{detail}</span>}
      </span>
    </button>
  )
}
