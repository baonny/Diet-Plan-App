import { Dices } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router'
import { useDispatch, useDoc, useStore } from '../app/store'
import { live } from '../core/doc'
import { useToday } from '../app/today'
import {
  carriedDishes,
  freeGroups,
  pickableRecipes,
  surpriseAll,
  type RecipeOrder,
} from '../core/dishes'
import { findPlan, leftToChoose, planLabel, planProgress } from '../core/plans'
import type { Plan } from '../core/types'
import { BottomBar } from '../ui/BottomBar'
import { Button } from '../ui/Button'
import { ButtonLink } from '../ui/ButtonLink'
import { PageHeader } from '../ui/PageHeader'
import { useToast } from '../ui/useToast'
import { PlanNotFound } from './plan/PlanNotFound'
import { CarriedOver } from './setup/CarriedOver'
import { PickGroup } from './setup/PickGroup'
import { count, surpriseAllOffWords } from './setup/words'
import { RecipeOrderChoice } from './shared/RecipeOrderChoice'
import { RecipeSearch } from './shared/RecipeSearch'

/** Choose your food: fills the protein groups of a saved plan. Every tap is saved at once. */
export function PickScreen() {
  const { planId } = useParams()
  const doc = useDoc()
  const today = useToday()
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState<RecipeOrder>('name')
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
        <div className="flex flex-col gap-3">
          {/* Help for the first plan only. */}
          {live(doc.plans).length <= 1 && (
            <p className="text-ink-muted">
              Tap a dish to add it. Tap again to have it twice. Tap the minus to take one off.
            </p>
          )}
          <RecipeSearch value={search} onChange={setSearch} />
          <RecipeOrderChoice value={order} onChange={setOrder} />
          <SurpriseAll plan={plan} onAnnounce={setAnnouncement} />
        </div>
        {carried.length > 0 && <CarriedOver dishes={carried} />}
        {plan.groups.map((group) => (
          <PickGroup
            key={group.id}
            plan={plan}
            group={group}
            search={search}
            order={order}
            onAnnounce={setAnnouncement}
          />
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

interface SurpriseAllProps {
  plan: Plan
  /** Called with a sentence about the change, for screen readers. */
  onAnnounce: (message: string) => void
}

/** "Surprise me" for every group at once: fills all the free days with random recipes. */
function SurpriseAll({ plan, onAnnounce }: SurpriseAllProps) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const { getDoc } = useStore()
  const toast = useToast()
  const free = freeGroups(doc, plan.id)
  const off = surpriseAllOffWords(
    free.length,
    free.some((group) => pickableRecipes(doc, group).length > 0),
  )

  function surprise() {
    const before = planProgress(doc, plan).picked
    const undo = dispatch(surpriseAll(plan.id, Math.random))
    const message = `Added ${count(planProgress(getDoc(), plan).picked - before, 'dish', 'dishes')}`
    toast({ message, action: { label: 'Undo', onAction: undo } })
    onAnnounce(`${message}.`)
  }

  return (
    <Button
      variant="secondary"
      icon={Dices}
      className="self-start"
      disabled={off !== undefined}
      disabledReason={off}
      onClick={surprise}
    >
      Surprise me for everything
    </Button>
  )
}
