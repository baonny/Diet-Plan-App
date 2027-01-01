import { Dices } from 'lucide-react'
import { useId } from 'react'
import { useDispatch, useDoc } from '../../app/store'
import { useToday } from '../../app/today'
import {
  byRecipeOrder,
  freeSlots,
  groupChoices,
  lastCookedHint,
  pickDish,
  surpriseMe,
  unpickDish,
  type Choice,
  type RecipeOrder,
} from '../../core/dishes'
import { groupLabel } from '../../core/plans'
import { proteinName } from '../../core/proteins'
import { matchesSearch } from '../../core/recipes'
import type { Group, Plan } from '../../core/types'
import { Banner } from '../../ui/Banner'
import { Button } from '../../ui/Button'
import { ButtonLink } from '../../ui/ButtonLink'
import { ProgressRing } from '../../ui/ProgressRing'
import { Section } from '../../ui/Section'
import { useToast } from '../../ui/useToast'
import { PickCard } from './PickCard'
import { isEitherOr } from './rows'
import { count, groupHint, surpriseOffWords, tooManyWords } from './words'

interface PickGroupProps {
  plan: Plan
  group: Group
  /** What is typed in the search box. Only the recipes that match are listed. */
  search: string
  /** The order the recipes are listed in. */
  order: RecipeOrder
  /** Called with a sentence about each change, for screen readers. */
  onAnnounce: (message: string) => void
}

/** One protein group of a plan: how full it is, and the recipes that can go into it. */
export function PickGroup({ plan, group, search, order, onAnnounce }: PickGroupProps) {
  const doc = useDoc()
  const today = useToday()
  const dispatch = useDispatch()
  const toast = useToast()
  const id = useId()
  const hintId = `${id}-hint`
  const addRecipeId = `${id}-add-recipe`
  const cardId = ({ recipe }: Choice) => `${id}-${recipe.id}`

  const label = groupLabel(doc, group)
  const choices = groupChoices(doc, plan.id, group)
  const fitting = choices.filter(({ canAdd }) => canAdd).length
  const inOrder = byRecipeOrder(doc, order)
  const listed = choices
    .filter(({ recipe }) => matchesSearch(recipe, search))
    .toSorted((a, b) => inOrder(a.recipe, b.recipe))
  const free = freeSlots(doc, plan.id, group)
  const picked = group.count - free

  const canTakeOff = choices.some((choice) => choice.picked > choice.done)
  const hint = groupHint(free, fitting, group.count, canTakeOff)
  const surpriseOff = surpriseOffWords(free, fitting)

  function pick({ recipe }: Choice) {
    dispatch(pickDish(plan.id, group.id, recipe.id))
    onAnnounce(`${recipe.name} added. ${picked + 1} of ${group.count} chosen.`)
  }

  function unpick(choice: Choice) {
    dispatch(unpickDish(plan.id, group.id, choice.recipe.id))
    onAnnounce(`${choice.recipe.name} taken off. ${picked - 1} of ${group.count} chosen.`)
    // A recipe that no longer fits leaves the list with its last dish. The focus then moves to
    // the card next to it, or to "Add a recipe" when it was the only card.
    if (!choice.canAdd && choice.picked === 1) {
      const index = listed.indexOf(choice)
      const neighbour = listed[index + 1] ?? listed[index - 1]
      document.getElementById(neighbour ? cardId(neighbour) : addRecipeId)?.focus()
    }
  }

  function surprise() {
    const undo = dispatch(surpriseMe(plan.id, group.id, Math.random))
    toast({
      message: `Added ${count(free, 'dish', 'dishes')} to ${label}`,
      action: { label: 'Undo', onAction: undo },
    })
  }

  const surpriseButton = (
    <Button
      variant="secondary"
      icon={Dices}
      disabled={surpriseOff !== undefined}
      disabledReason={surpriseOff}
      onClick={surprise}
    >
      Surprise me
    </Button>
  )

  return (
    <Section
      title={label}
      action={
        <>
          <ProgressRing label={label} value={picked} max={group.count} />
          <span className="max-md:hidden">{surpriseButton}</span>
        </>
      }
    >
      {/* On a phone the button sits here, under the heading, so the group's name has room. */}
      <div className="flex items-start gap-3">
        {/* The ring's numbers in words, then what the group has to say, if anything. */}
        <p id={hintId} className="min-w-0 flex-1 py-2.5 text-ink-muted md:py-0">
          {picked} of {group.count} chosen.{hint !== undefined && ` ${hint}`}
        </p>
        <span className="md:hidden">{surpriseButton}</span>
      </div>

      {free < 0 && <Banner tone="warning">{tooManyWords(label, picked, group.count)}</Banner>}
      {fitting === 0 && (
        <Banner
          action={
            <ButtonLink
              id={addRecipeId}
              variant="secondary"
              to={`/recipes/new?protein=${encodeURIComponent(group.proteinIds[0] ?? '')}`}
            >
              Add a recipe
            </ButtonLink>
          }
        >
          {isEitherOr(group) ? 'No recipes for these proteins yet.' : `No ${label} recipes yet.`}
        </Banner>
      )}

      {choices.length > 0 && listed.length === 0 && (
        <p className="text-ink-muted">No recipe here matches your search.</p>
      )}
      {listed.length > 0 && (
        <ul role="list" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {listed.map((choice) => (
            <PickCard
              key={choice.recipe.id}
              id={cardId(choice)}
              choice={choice}
              protein={
                isEitherOr(group) ? proteinName(doc, choice.recipe.mainProteinId) : undefined
              }
              hint={lastCookedHint(doc, choice.recipe.id, today)}
              hasRoom={free > 0}
              fullHintId={free === 0 ? hintId : undefined}
              onPick={() => pick(choice)}
              onUnpick={() => unpick(choice)}
            />
          ))}
        </ul>
      )}
    </Section>
  )
}
