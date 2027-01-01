import { Beef } from 'lucide-react'
import { useId, useRef, type Ref } from 'react'
import { useDoc } from '../../app/store'
import { planDays } from '../../core/dates'
import { daysLeft, previousPlan } from '../../core/plans'
import type { Group, IsoDate, PlanKind } from '../../core/types'
import { Button } from '../../ui/Button'
import { ButtonLink } from '../../ui/ButtonLink'
import { EmptyState } from '../../ui/EmptyState'
import { AddEitherOrGroup } from './AddEitherOrGroup'
import { BottomBar } from '../../ui/BottomBar'
import { Section } from '../../ui/Section'
import { DaysCounter } from './DaysCounter'
import { DaysRows } from './DaysRows'
import { LastPlanNote } from './LastPlanNote'
import { isEitherOr } from './rows'
import { count } from './words'

interface ProteinsStepProps {
  headingRef: Ref<HTMLHeadingElement>
  kind: PlanKind
  startDate: IsoDate
  /** How many dishes move in from the plan before. Each uses one day. */
  carried: number
  /** One row per protein, then the either-or groups. A row may have no days. */
  rows: Group[]
  onRows: (rows: Group[]) => void
  onBack: () => void
  onCreate: () => void
}

/** The last step of a new plan: sharing its days out over the proteins. */
export function ProteinsStep({
  headingRef,
  kind,
  startDate,
  carried,
  rows,
  onRows,
  onBack,
  onCreate,
}: ProteinsStepProps) {
  const doc = useDoc()
  const counterId = useId()
  const addGroupButton = useRef<HTMLButtonElement>(null)

  const days = planDays(kind, startDate)
  const left = daysLeft(kind, startDate, rows, carried)
  const previous = previousPlan(doc, startDate)

  return (
    <>
      <div className="flex animate-fade-in flex-col gap-4">
        <Section title="How many days of each protein?" headingRef={headingRef}>
          <p className="text-ink-muted">
            {count(days - carried, 'dinner')} to share out
            {carried > 0 && ` (${carried} ${carried === 1 ? 'is' : 'are'} carried over)`}.
            {/* Help for the first plan only. */}
            {previous === null &&
              ' When none are left, take a day off one protein to add it to another.'}
          </p>
          {previous !== null && <LastPlanNote planId={previous.id} />}

          {rows.length === 0 && (
            <EmptyState
              icon={Beef}
              title="No proteins yet"
              text="Add a protein in Settings, then come back to make your plan."
              action={<ButtonLink to="/settings/proteins">Go to proteins</ButtonLink>}
            />
          )}
          <DaysRows rows={rows} onRows={onRows} left={left} addGroupButton={addGroupButton} />
          <AddEitherOrGroup
            buttonRef={addGroupButton}
            taken={rows.filter(isEitherOr)}
            // A new group takes the days that are left, and one day when none are.
            days={Math.max(left, 1)}
            onAdd={(group) => onRows([...rows, group])}
          />
        </Section>
      </div>

      <BottomBar endsContentOnDesktop>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button variant="secondary" onClick={onBack}>
            Back
          </Button>
          <DaysCounter
            id={counterId}
            days={days}
            left={left}
            className="order-first basis-full md:order-none md:ml-auto md:basis-auto"
          />
          {/* While the button is off the counter is its reason, so that is not written twice. */}
          <Button
            className="flex-1 md:flex-none"
            disabled={left !== 0}
            aria-describedby={counterId}
            onClick={onCreate}
          >
            Create plan
          </Button>
        </div>
      </BottomBar>
    </>
  )
}
