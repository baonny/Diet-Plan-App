import { ListChecks, ShoppingBasket } from 'lucide-react'
import { useRef } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { useDoc } from '../app/store'
import { useToday } from '../app/today'
import { groceryItems, groceryList } from '../core/grocery'
import { findPlan, homePlan, planLabel } from '../core/plans'
import type { Id } from '../core/types'
import { ButtonLink } from '../ui/ButtonLink'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import { SegmentedControl } from '../ui/SegmentedControl'
import { AddItem } from './groceries/AddItem'
import { emptyListReason, type EmptyListReason } from './groceries/emptyList'
import { GroceryLists } from './groceries/GroceryLists'
import { laterPlan } from './groceries/laterPlan'
import { NoIngredientsNote } from './groceries/NoIngredientsNote'
import { groceryRows, sectionOf } from './groceries/rows'
import { recipesWithoutIngredients } from './groceries/withoutIngredients'
import { PlanNotFound } from './plan/PlanNotFound'
import { RowLink } from './plan/RowLink'

const planChoices = [
  { value: 'this', label: 'This plan' },
  { value: 'next', label: 'Next plan' },
] as const

/** The way to what the app remembers for every list: usual items and their shops. */
const usualItems = (
  <div className="mt-6">
    <RowLink
      to="/groceries/usual"
      icon={ListChecks}
      label="Shops and usual items"
      note="What you always have at home, and where you buy things"
    />
  </div>
)

export function GroceriesScreen() {
  const { planId } = useParams()
  const [search, setSearch] = useSearchParams()
  const doc = useDoc()
  const today = useToday()
  const addInput = useRef<HTMLInputElement>(null)
  // The Groceries tab shows the plan the home screen shows, and the one after it when asked.
  // A plan's own address shows that plan.
  const tabPlan = planId === undefined ? homePlan(doc, today) : null
  const tabNext = tabPlan === null ? null : laterPlan(doc, tabPlan, today)
  const showsNext = tabNext !== null && search.get('plan') === 'next'
  const plan =
    planId === undefined ? (showsNext ? tabNext : tabPlan) : (findPlan(doc, planId) ?? null)

  if (plan === null && planId === undefined) {
    return (
      <>
        <PageHeader title="Groceries" />
        <EmptyState
          icon={ShoppingBasket}
          title="No plan yet"
          text="Your grocery list builds itself from the dishes you choose."
          action={<ButtonLink to="/plans/new">New plan</ButtonLink>}
        />
        {usualItems}
      </>
    )
  }
  if (plan === null || plan.deleted)
    return <PlanNotFound title="Groceries" plan={plan ?? undefined} />

  const rows = groceryRows(groceryList(doc, plan.id), groceryItems(doc, plan.id))
  const toBuy = rows.filter((row) => sectionOf(row) === 'toBuy').length
  const label = `For ${planLabel(plan)}`

  return (
    <>
      <PageHeader
        title="Groceries"
        subtitle={rows.length === 0 ? label : `${label} · ${toBuy} to buy`}
        back={planId === undefined ? undefined : { to: `/plans/${plan.id}`, label: 'Plan' }}
      />
      {tabNext !== null && (
        <SegmentedControl
          label="Which plan to shop for"
          options={planChoices}
          value={showsNext ? 'next' : 'this'}
          // The address remembers the choice, so coming back to the list shows the same plan.
          onChange={(choice) =>
            setSearch(choice === 'next' ? { plan: 'next' } : {}, { replace: true })
          }
          className="mb-4"
        />
      )}
      {/* A new key for each plan: what was typed for one plan is not added to the other. */}
      <AddItem key={`add-${plan.id}`} planId={plan.id} rows={rows} inputRef={addInput} />
      {rows.length === 0 ? (
        <NothingToBuy planId={plan.id} reason={emptyListReason(doc, plan, today)} />
      ) : (
        <GroceryLists key={plan.id} planId={plan.id} rows={rows} addInput={addInput} />
      )}
      <NoIngredientsNote recipes={recipesWithoutIngredients(doc, plan.id)} />
      {usualItems}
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
        choose ? <ButtonLink to={`/plans/${planId}/pick`}>Choose your food</ButtonLink> : undefined
      }
    />
  )
}
