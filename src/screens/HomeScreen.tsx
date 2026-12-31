import { CalendarDays, CalendarPlus, ChefHat, ChevronRight, Plus } from 'lucide-react'
import { useDoc } from '../app/store'
import { useToday } from '../app/today'
import { addDays } from '../core/dates'
import { live } from '../core/doc'
import { hasEnded, homePlan, previousPlan, uncookedDishes } from '../core/plans'
import type { IsoDate, Plan } from '../core/types'
import { ButtonLink } from '../ui/ButtonLink'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import { PlanView } from './plan/PlanView'
import { countOf } from './plan/planWords'
import { RowLink } from './plan/RowLink'
import { TodayFeeling } from './plan/TodayFeeling'

/** The plan to work through now, or the first step towards having one. */
export function HomeScreen() {
  const doc = useDoc()
  const today = useToday()
  const plan = homePlan(doc, today)

  if (plan === null) {
    return (
      <>
        <PageHeader title="Your plan" />
        {live(doc.recipes).length === 0 ? <Welcome /> : <NoPlanYet />}
      </>
    )
  }

  return (
    <PlanView
      // A different plan is a different view: nothing held for the old one carries over.
      key={plan.id}
      plan={plan}
      actions={
        <ButtonLink to="/plans/new" variant="secondary">
          New plan
        </ButtonLink>
      }
      notice={<LastPlanLink shown={plan} today={today} />}
      belowDishes={<TodayFeeling today={today} />}
      extraLink={<RowLink to="/plans" icon={CalendarDays} label="All plans" />}
    />
  )
}

/** Leads to the plan before the one shown, once it has ended with dishes still to cook. */
function LastPlanLink({ shown, today }: { shown: Plan; today: IsoDate }) {
  const doc = useDoc()
  const last = previousPlan(doc, addDays(shown.startDate, -1))
  if (last === null || !hasEnded(last, today)) return null
  const left = uncookedDishes(doc, last.id).length
  if (left === 0) return null

  return (
    // Pulled left by its own padding, so the words line up with the page title, and up a
    // little, so the line reads as part of the header.
    <ButtonLink to={`/plans/${last.id}`} variant="ghost" className="-mt-2 -ml-5 self-start">
      {countOf(left, 'dish', 'dishes')} left in your last plan
      <ChevronRight aria-hidden className="-ml-1 size-5 shrink-0" />
    </ButtonLink>
  )
}

/** First run: no recipes and no plan. */
function Welcome() {
  return (
    <>
      <EmptyState
        icon={ChefHat}
        title="Welcome to Dinner Plan"
        text="Start by adding a few recipes. Then make your first plan."
        action={
          <ButtonLink to="/recipes/new" icon={Plus}>
            Add your first recipe
          </ButtonLink>
        }
      />
      <p className="text-center">
        <ButtonLink to="/settings/sync" variant="ghost">
          <span>
            <span className="font-medium text-ink-muted">
              Already use Dinner Plan on another device?
            </span>{' '}
            Get your data
          </span>
        </ButtonLink>
      </p>
    </>
  )
}

function NoPlanYet() {
  return (
    <EmptyState
      icon={CalendarPlus}
      title="No plan yet"
      text="Say how many days of each protein you want, then choose the dishes."
      action={<ButtonLink to="/plans/new">Make a plan</ButtonLink>}
    />
  )
}
