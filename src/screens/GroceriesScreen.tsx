import { CalendarX, ShoppingBasket } from 'lucide-react'
import { useParams } from 'react-router'
import { useDoc } from '../app/store'
import { useToday } from '../app/today'
import { groceryList } from '../core/grocery'
import { findPlan, homePlan, planLabel } from '../core/plans'
import type { Id } from '../core/types'
import { ButtonLink } from '../ui/ButtonLink'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import { emptyListReason, type EmptyListReason } from './groceries/emptyList'
import { GroceryLists } from './groceries/GroceryLists'
import { NoIngredientsNote } from './groceries/NoIngredientsNote'
import { recipesWithoutIngredients } from './groceries/withoutIngredients'

export function GroceriesScreen() {
  const { planId } = useParams()
  const doc = useDoc()
  const today = useToday()
  // The Groceries tab shows the plan the home screen shows. A plan's own address shows that plan.
  const plan = planId === undefined ? homePlan(doc, today) : (findPlan(doc, planId) ?? null)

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
        <NothingToBuy planId={plan.id} reason={emptyListReason(doc, plan, today)} />
      ) : (
        <GroceryLists planId={plan.id} lines={lines} />
      )}
      <NoIngredientsNote recipes={recipesWithoutIngredients(doc, plan.id)} />
    </>
  )
}

const emptyWords: Record<EmptyListReason, { title: string; text: string; choose: boolean }> = {
  'no-dishes': {
    title: 'Nothing to buy yet',
    text: 'Choose your dishes and the list fills in.',
    choose: true,
  },
  // The note under it names the recipes, each with a link to its form.
  'no-ingredients': {
    title: 'No ingredients listed yet',
    text: 'Add ingredients to your recipes and the list fills in.',
    choose: false,
  },
  'more-to-choose': {
    title: 'Nothing left to buy',
    text: 'The dishes you chose so far are done.',
    choose: true,
  },
  'all-done': {
    title: 'Nothing left to buy',
    text: 'Every dish of this plan is done.',
    choose: false,
  },
}

/** What a plan with an empty list shows: why it is empty, and the way to more dishes if any. */
function NothingToBuy({ planId, reason }: { planId: Id; reason: EmptyListReason }) {
  const { title, text, choose } = emptyWords[reason]
  return (
    <EmptyState
      icon={ShoppingBasket}
      title={title}
      text={text}
      action={
        choose ? <ButtonLink to={`/plans/${planId}/pick`}>Choose dishes</ButtonLink> : undefined
      }
    />
  )
}
