import { flushSync } from 'react-dom'
import { useDispatch, useDoc } from '../../app/store'
import { useToday } from '../../app/today'
import {
  canRestorePlan,
  planLabel,
  removePlanForGood,
  removedPlans,
  restorePlan,
} from '../../core/plans'
import type { Plan } from '../../core/types'
import { useToast } from '../../ui/useToast'
import { RemovedList } from '../shared/RemovedList'
import { planCardId } from './plansByTime'

function restoreButtonId(plan: Plan): string {
  return `restore-${plan.id}`
}

/**
 * The deleted plans that can come back, each with the way to do it and the way to remove it
 * for good. Nothing when there are none. A plan whose carried-over dishes have moved on is not
 * listed: it would come back short. `onRestore` is called just before a plan comes back, so
 * the screen can make sure its card will be in view.
 */
export function DeletedPlans({ onRestore }: { onRestore: () => void }) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  const today = useToday()
  const removed = removedPlans(doc).filter((plan) => canRestorePlan(doc, plan))

  function restore(plan: Plan, neighbour: Plan | undefined) {
    const hadFocus = document.activeElement?.id === restoreButtonId(plan)
    // Done at once, so the row is gone and the plan's card is there before the focus moves.
    const undo = flushSync(() => {
      onRestore()
      return dispatch(restorePlan(plan.id))
    })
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

  function removeForGood(plan: Plan) {
    dispatch(removePlanForGood(plan.id))
    toast({ message: `Plan ${planLabel(plan, today)} is gone for good` })
  }

  return (
    <RemovedList
      title="Deleted plans"
      items={removed}
      name={(plan) => planLabel(plan, today)}
      spokenName={(plan) => `plan ${planLabel(plan, today)}`}
      restoreId={restoreButtonId}
      onRestore={restore}
      onRemoveForGood={removeForGood}
    >
      The plan and its dishes are erased on all your devices.
    </RemovedList>
  )
}
