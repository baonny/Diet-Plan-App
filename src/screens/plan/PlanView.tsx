import { ShoppingBasket, Utensils } from 'lucide-react'
import { LayoutGroup, motion } from 'motion/react'
import { useId, type ReactNode } from 'react'
import { useDoc } from '../../app/store'
import { useToday } from '../../app/today'
import { groceryList } from '../../core/grocery'
import { leftToChoose, planLabel, planProgress } from '../../core/plans'
import type { Plan } from '../../core/types'
import { Banner } from '../../ui/Banner'
import { ButtonLink } from '../../ui/ButtonLink'
import { Card } from '../../ui/Card'
import { transitions } from '../../ui/motion'
import { PageHeader, type PageHeaderProps } from '../../ui/PageHeader'
import { ProgressRing } from '../../ui/ProgressRing'
import { ChangeDays } from './ChangeDays'
import { DishLists } from './DishLists'
import { doneDays, planCallouts, planSubtitle } from './planWords'
import { ProgressWords } from './ProgressWords'
import { RowLink } from './RowLink'

interface PlanViewProps {
  plan: Plan
  /** Both are passed on to the page header. */
  back?: PageHeaderProps['back']
  actions?: ReactNode
  /** A line shown under the header, above the plan itself. */
  notice?: ReactNode
  /** Shown under the dishes, above the plan's links. */
  belowDishes?: ReactNode
  /** One more row link after the plan's own. */
  extraLink?: ReactNode
}

/** A plan being worked through: how far it is, what it still needs, and its dishes to tick off. */
export function PlanView({ plan, back, actions, notice, belowDishes, extraLink }: PlanViewProps) {
  const doc = useDoc()
  const today = useToday()
  const layoutGroup = useId()
  const progress = planProgress(doc, plan)
  const callouts = planCallouts(doc, plan, today)
  const toBuy = groceryList(doc, plan.id).filter((line) => !line.ticked).length

  return (
    <>
      <PageHeader
        title={planLabel(plan)}
        subtitle={planSubtitle(plan, today)}
        back={back}
        actions={actions}
      />
      {/* One group, so the blocks under a list glide along when a row leaves it. The group's
          own id keeps rows from flying in from another screen that shows the same plan. */}
      <LayoutGroup id={layoutGroup}>
        <div className="flex flex-col gap-4">
          {notice}

          <Card className="flex items-center gap-4">
            <ProgressRing
              size="lg"
              label="Dishes done"
              value={doneDays(progress)}
              max={progress.days}
            />
            <p className="min-w-0 text-lg font-bold">
              <ProgressWords progress={progress} toChoose={leftToChoose(doc, plan, today)} />
            </p>
          </Card>

          {callouts.length > 0 && (
            <div className="flex flex-col gap-2">
              {callouts.map(({ id, tone, message, action }) => (
                <Banner
                  key={id}
                  tone={tone}
                  action={
                    action && (
                      <ButtonLink to={action.to} variant="secondary">
                        {action.label}
                      </ButtonLink>
                    )
                  }
                >
                  {message}
                </Banner>
              ))}
            </div>
          )}

          <DishLists plan={plan} today={today} />
          {belowDishes}

          <motion.ul
            role="list"
            layout="position"
            transition={transitions.rowMove}
            className="flex flex-col gap-2"
          >
            <li>
              <RowLink
                to={`/plans/${plan.id}/groceries`}
                icon={ShoppingBasket}
                label="Grocery list"
                detail={toBuy === 0 ? 'Nothing to buy' : `${toBuy} to buy`}
              />
            </li>
            <li>
              <RowLink to={`/plans/${plan.id}/pick`} icon={Utensils} label="Choose your food" />
            </li>
            <li>
              <ChangeDays plan={plan} />
            </li>
            {extraLink !== undefined && <li>{extraLink}</li>}
          </motion.ul>
        </div>
      </LayoutGroup>
    </>
  )
}
