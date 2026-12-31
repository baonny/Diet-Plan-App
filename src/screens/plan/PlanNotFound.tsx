import { CalendarX } from 'lucide-react'
import { useDispatch, useDoc } from '../../app/store'
import { useToday } from '../../app/today'
import { isGone } from '../../core/doc'
import { canRestorePlan, planLabel, restorePlan } from '../../core/plans'
import type { Plan } from '../../core/types'
import { Button } from '../../ui/Button'
import { ButtonLink } from '../../ui/ButtonLink'
import { EmptyState } from '../../ui/EmptyState'
import { PageHeader, type PageHeaderProps } from '../../ui/PageHeader'
import { useToast } from '../../ui/useToast'

interface PlanNotFoundProps {
  /** The title of the screen that was asked for. */
  title: string
  back?: PageHeaderProps['back']
  /** The plan the address names, when there is one: it was deleted. */
  plan: Plan | undefined
}

/** What a plan's screens show for an address that names no plan, or a deleted one. */
export function PlanNotFound({ title, back, plan }: PlanNotFoundProps) {
  const doc = useDoc()
  const today = useToday()
  const dispatch = useDispatch()
  const toast = useToast()
  const allPlans = <ButtonLink to="/plans">See all plans</ButtonLink>

  function restore(deleted: Plan) {
    const undo = dispatch(restorePlan(deleted.id))
    toast({
      message: `Plan ${planLabel(deleted, today)} is back`,
      tone: 'success',
      action: { label: 'Undo', onAction: undo },
    })
  }

  let found
  // A plan that was removed for good is as good as never there.
  if (plan === undefined || isGone(plan)) {
    found = (
      <EmptyState
        icon={CalendarX}
        title="Plan not found"
        text="It may not have arrived from your other device yet."
        action={allPlans}
      />
    )
  } else if (canRestorePlan(doc, plan)) {
    found = (
      <EmptyState
        icon={CalendarX}
        title="This plan was deleted"
        text={`You can bring the plan for ${planLabel(plan, today)} back.`}
        action={<Button onClick={() => restore(plan)}>Restore plan</Button>}
      />
    )
  } else {
    found = (
      <EmptyState
        icon={CalendarX}
        title="This plan was deleted"
        text="The dishes it took over from the plan before have moved on, so it can't come back."
        action={allPlans}
      />
    )
  }

  return (
    <>
      <PageHeader title={title} back={back} />
      {found}
    </>
  )
}
