import { Trash2 } from 'lucide-react'
import { useNavigate, useParams } from 'react-router'
import { useDispatch, useDoc } from '../app/store'
import { canRemovePlan, findPlan, removePlan } from '../core/plans'
import type { Plan } from '../core/types'
import { Button } from '../ui/Button'
import { useToast } from '../ui/useToast'
import { PlanNotFound } from './plan/PlanNotFound'
import { PlanView } from './plan/PlanView'

const back = { to: '/plans', label: 'Plans' }

/** One plan, whichever it is: the same view as the home screen, plus the way to remove it. */
export function PlanScreen() {
  const { planId } = useParams()
  const doc = useDoc()
  const plan = findPlan(doc, planId)

  if (plan === undefined || plan.deleted) {
    return <PlanNotFound title="Plan" back={back} plan={plan} />
  }

  return (
    <>
      <PlanView plan={plan} back={back} />
      <RemovePlan plan={plan} />
    </>
  )
}

function RemovePlan({ plan }: { plan: Plan }) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  const navigate = useNavigate()

  function remove() {
    const undo = dispatch(removePlan(plan.id))
    toast({ message: 'Plan removed', action: { label: 'Undo', onAction: undo } })
    // Leaves in the same step as the plan goes, so "Plan not found" never shows in between.
    void navigate('/plans', { flushSync: true })
  }

  return (
    <div className="mt-8 flex justify-center">
      <Button
        variant="ghost-danger"
        icon={Trash2}
        disabled={!canRemovePlan(doc, plan.id)}
        disabledReason="A plan can't be removed once one of its dishes is done."
        onClick={remove}
        className="w-full max-w-xs"
      >
        Remove plan
      </Button>
    </div>
  )
}
