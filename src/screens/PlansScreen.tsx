import { CalendarDays } from 'lucide-react'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { useDoc } from '../app/store'
import { useToday } from '../app/today'
import type { Plan } from '../core/types'
import { Button } from '../ui/Button'
import { ButtonLink } from '../ui/ButtonLink'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import { Section } from '../ui/Section'
import { DeletedPlans } from './plan/DeletedPlans'
import { PlanCard } from './plan/PlanCard'
import { planCardId, plansByTime } from './plan/plansByTime'

/** How many ended plans are listed before "Show older" is asked for. */
const EARLIER_SHOWN = 4

/** Every plan, the running ones first, and the way to start a new one. */
export function PlansScreen() {
  const doc = useDoc()
  const today = useToday()
  const { now, comingUp, earlier } = plansByTime(doc, today)
  const noPlans = now.length + comingUp.length + earlier.length === 0
  const [showsOlder, setShowsOlder] = useState(false)
  const older = earlier.slice(EARLIER_SHOWN)

  function showOlder() {
    // Done at once, so the older plans are there before the focus moves to the first of them.
    flushSync(() => setShowsOlder(true))
    const [first] = older
    if (first !== undefined) document.getElementById(planCardId(first))?.focus()
  }

  return (
    <>
      <PageHeader
        title="Plans"
        back={{ to: '/', label: 'Plan' }}
        // With no plans the empty state below offers the same thing, once.
        actions={noPlans ? undefined : <ButtonLink to="/plans/new">New plan</ButtonLink>}
      />
      <div className="flex flex-col gap-4">
        {noPlans && (
          <EmptyState
            icon={CalendarDays}
            title="No plans yet"
            text="A plan is a week or a month of dinners, shared out by protein."
            action={<ButtonLink to="/plans/new">Make a plan</ButtonLink>}
          />
        )}
        <PlanSection title="Now" plans={now} />
        <PlanSection title="Coming up" plans={comingUp} />
        <PlanSection
          title="Earlier"
          plans={showsOlder ? earlier : earlier.slice(0, EARLIER_SHOWN)}
        />
        {older.length > 0 && !showsOlder && (
          <Button variant="secondary" className="self-center" onClick={showOlder}>
            Show older
          </Button>
        )}
        {/* A plan that comes back may be an older one: they are all shown, so it is seen. */}
        <DeletedPlans onRestore={() => setShowsOlder(true)} />
      </div>
    </>
  )
}

/** A titled group of plan cards. Not shown at all when it has no plans. */
function PlanSection({ title, plans }: { title: string; plans: Plan[] }) {
  if (plans.length === 0) return null

  return (
    <Section title={title}>
      {/* The role keeps it a list for VoiceOver, which drops a list that has no bullets. */}
      <ul role="list" className="grid gap-3 md:grid-cols-2">
        {plans.map((plan) => (
          <li key={plan.id}>
            <PlanCard plan={plan} />
          </li>
        ))}
      </ul>
    </Section>
  )
}
