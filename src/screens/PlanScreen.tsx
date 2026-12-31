import { CalendarSearch, Trash2 } from 'lucide-react'
import { useNavigate, useParams } from 'react-router'
import { useDispatch, useDoc } from '../app/store'
import { live } from '../core/doc'
import { canRemovePlan, removePlan } from '../core/plans'
import type { Plan } from '../core/types'
import { Button } from '../ui/Button'
import { ButtonLink } from '../ui/ButtonLink'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import { useToast } from '../ui/useToast'
import { PlanView } from './plan/PlanView'

const back = { to: '/plans', label: 'Plans' }

/** One plan, whichever it is: the same view as the home screen, plus the way to delete it. */
export function PlanScreen() {
  const { planId } = useParams()
  const doc = useDoc()
  const plan = live(doc.plans).find(({ id }) => id === planId)

  if (plan === undefined) {
    return (
      <>
        <PageHeader title="Plan" back={back} />
        <EmptyState
          icon={CalendarSearch}
          title="Plan not found"
          text="It may have been deleted, or not arrived from your other device yet."
          action={<ButtonLink to="/plans">See all plans</ButtonLink>}
        />
      </>
    )
  }

  return (
    <>
      <PlanView plan={plan} back={back} />
      <DeletePlan plan={plan} />
    </>
  )
}

function DeletePlan({ plan }: { plan: Plan }) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  const navigate = useNavigate()

  function remove() {
    const undo = dispatch(removePlan(plan.id))
    toast({ message: 'Plan deleted', action: { label: 'Undo', onAction: undo } })
    // Leaves in the same step as the plan goes, so "Plan not found" never shows in between.
    void navigate('/plans', { flushSync: true })
  }

  return (
    <div className="mt-8 flex justify-center">
      <Button
        variant="ghost"
        icon={Trash2}
        disabled={!canRemovePlan(doc, plan.id)}
        disabledReason="A plan with cooked dishes can't be deleted."
        onClick={remove}
        // Button has no quiet red look, so the colour is set on the button inside it.
        className="w-full max-w-xs [&>button]:text-danger"
      >
        Delete plan
      </Button>
    </div>
  )
}
