import { CalendarX, ShoppingBasket } from 'lucide-react'
import { useParams } from 'react-router'
import { useDoc } from '../app/store'
import { useToday } from '../app/today'
import { groceryList } from '../core/grocery'
import { homePlan, planLabel, planProgress } from '../core/plans'
import type { Doc, Plan } from '../core/types'
import { ButtonLink } from '../ui/ButtonLink'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import { GroceryLists } from './groceries/GroceryLists'
import { NoIngredientsNote } from './groceries/NoIngredientsNote'
import { recipesWithoutIngredients } from './groceries/withoutIngredients'

export function GroceriesScreen() {
  const { planId } = useParams()
  const doc = useDoc()
  const today = useToday()
  // The Groceries tab shows the plan the home screen shows. A plan's own address shows that plan.
  const plan = planId === undefined ? homePlan(doc, today) : (doc.plans[planId] ?? null)

  if (plan === null || plan.deleted) {
    return (
      <>
        <PageHeader title="Groceries" />
        {planId === undefined ? (
          <EmptyState
            icon={ShoppingBasket}
            title="No plan yet"
            text="Your grocery list builds itself from the dishes you choose."
            action={<ButtonLink to="/plans/new">Make a plan</ButtonLink>}
          />
        ) : (
          <EmptyState
            icon={CalendarX}
            title="Plan not found"
            text="This plan may have been removed, or it has not reached this device yet."
            action={<ButtonLink to="/plans">See all plans</ButtonLink>}
          />
        )}
      </>
    )
  }

  const lines = groceryList(doc, plan.id)
  const toBuy = lines.filter((line) => !line.ticked).length
  const label = `For ${planLabel(plan)}`

  return (
    <>
      <PageHeader
        title="Groceries"
        subtitle={lines.length === 0 ? label : `${label} · ${toBuy} to buy`}
        back={planId === undefined ? undefined : { to: `/plans/${plan.id}`, label: 'Plan' }}
      />
      {lines.length === 0 ? (
        <NothingToBuy doc={doc} plan={plan} />
      ) : (
        <GroceryLists planId={plan.id} lines={lines} />
      )}
      <NoIngredientsNote recipes={recipesWithoutIngredients(doc, plan.id)} />
    </>
  )
}

/** What a plan with an empty list shows: every dish is done, or there is nothing to shop for yet. */
function NothingToBuy({ doc, plan }: { doc: Doc; plan: Plan }) {
  const { picked, toCook } = planProgress(doc, plan)

  return picked > 0 && toCook === 0 ? (
    <EmptyState
      icon={ShoppingBasket}
      title="Nothing left to buy"
      text="Every dish of this plan is done."
    />
  ) : (
    <EmptyState
      icon={ShoppingBasket}
      title="Nothing to buy yet"
      text="Choose your dishes and the list fills in."
      action={<ButtonLink to={`/plans/${plan.id}/pick`}>Choose dishes</ButtonLink>}
    />
  )
}
