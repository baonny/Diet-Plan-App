import { useState } from 'react'
import { useParams } from 'react-router'
import { useDoc } from '../app/store'
import { useToday } from '../app/today'
import { carriedDishes } from '../core/dishes'
import { findPlan, leftToChoose, planLabel, planProgress } from '../core/plans'
import { BottomBar } from '../ui/BottomBar'
import { ButtonLink } from '../ui/ButtonLink'
import { PageHeader } from '../ui/PageHeader'
import { PlanNotFound } from './plan/PlanNotFound'
import { CarriedOver } from './setup/CarriedOver'
import { PickGroup } from './setup/PickGroup'

/** Choose your food: fills the protein groups of a saved plan. Every tap is saved at once. */
export function PickScreen() {
  const { planId } = useParams()
  const doc = useDoc()
  const today = useToday()
  // The last change in words, read out by screen readers.
  const [announcement, setAnnouncement] = useState('')

  const plan = findPlan(doc, planId)
  if (plan === undefined || plan.deleted) {
    return <PlanNotFound title="Choose your food" plan={plan} />
  }

  const { picked, days } = planProgress(doc, plan)
  const carried = carriedDishes(doc, plan.id)

  return (
    <>
      <PageHeader
        title="Choose your food"
        subtitle={planLabel(plan)}
        back={{ to: `/plans/${plan.id}`, label: 'Plan' }}
      />

      <div className="flex flex-col gap-6">
        <p className="text-ink-muted">Tap a dish to add it. Tap again to have it twice.</p>
        {carried.length > 0 && <CarriedOver dishes={carried} />}
        {plan.groups.map((group) => (
          <PickGroup key={group.id} plan={plan} group={group} onAnnounce={setAnnouncement} />
        ))}
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>

      <BottomBar>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-bold">
              {picked} of {days} dishes chosen
            </p>
            {leftToChoose(doc, plan, today) > 0 && (
              <p className="text-sm text-ink-muted">You can choose the rest later.</p>
            )}
          </div>
          <ButtonLink to={`/plans/${plan.id}`}>Done</ButtonLink>
        </div>
      </BottomBar>
    </>
  )
}
