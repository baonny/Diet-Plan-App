import { flushSync } from 'react-dom'
import { useDispatch, useDoc } from '../../app/store'
import { useToday } from '../../app/today'
import { canRestorePlan, planLabel, removedPlans, restorePlan } from '../../core/plans'
import type { Plan } from '../../core/types'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Section } from '../../ui/Section'
import { useToast } from '../../ui/useToast'
import { planCardId } from './plansByTime'

function restoreButtonId(plan: Plan): string {
  return `restore-${plan.id}`
}

/**
 * The deleted plans that can come back, each with the way to do it. Nothing when there are none.
 * A plan whose carried-over dishes have moved on is not listed: it would come back short.
 */
export function DeletedPlans() {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  const today = useToday()
  const removed = removedPlans(doc).filter((plan) => canRestorePlan(doc, plan))

  if (removed.length === 0) return null

  function restore(plan: Plan, button: HTMLButtonElement) {
    const at = removed.indexOf(plan)
    const neighbour = removed[at + 1] ?? removed[at - 1]
    const hadFocus = document.activeElement === button
    // Done at once, so the row is gone and the plan's card is there before the focus moves.
    const undo = flushSync(() => dispatch(restorePlan(plan.id)))
    toast({
      message: `Plan ${planLabel(plan, today)} is back`,
      tone: 'success',
      action: { label: 'Undo', onAction: undo },
    })
    if (!hadFocus) return
    // The next row takes the focus, else the one before, else the plan back in the list above.
    const heir = neighbour === undefined ? planCardId(plan) : restoreButtonId(neighbour)
    document.getElementById(heir)?.focus()
  }

  return (
    <Section title="Deleted plans" count={removed.length}>
      <Card className="py-2">
        <ul role="list" className="divide-y divide-line">
          {removed.map((plan) => (
            <li key={plan.id} className="flex items-center gap-3 py-2">
              <p className="min-w-0 flex-1 font-bold">{planLabel(plan, today)}</p>
              <Button
                id={restoreButtonId(plan)}
                variant="secondary"
                aria-label={`Restore plan ${planLabel(plan, today)}`}
                onClick={(event) => restore(plan, event.currentTarget)}
              >
                Restore
              </Button>
            </li>
          ))}
        </ul>
      </Card>
    </Section>
  )
}
