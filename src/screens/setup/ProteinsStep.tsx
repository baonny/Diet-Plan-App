import { Beef } from 'lucide-react'
import { useId, useRef, type Ref } from 'react'
import { useDoc } from '../../app/store'
import { planDays } from '../../core/dates'
import { daysLeft, groupLabel, previousPlan } from '../../core/plans'
import { recipesByProtein } from '../../core/recipes'
import type { Group, Id, IsoDate, PlanKind } from '../../core/types'
import { Button } from '../../ui/Button'
import { ButtonLink } from '../../ui/ButtonLink'
import { Card } from '../../ui/Card'
import { EmptyState } from '../../ui/EmptyState'
import { AddEitherOrGroup } from './AddEitherOrGroup'
import { BottomBar } from './BottomBar'
import { DaysCounter } from './DaysCounter'
import { DaysRow } from './DaysRow'
import { LastPlanNote } from './LastPlanNote'
import { isEitherOr } from './rows'
import { StepSection } from './StepSection'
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
  const proteins = rows.filter((row) => !isEitherOr(row))
  const eitherOr = rows.filter(isEitherOr)
  const recipes = recipesByProtein(doc)

  function recipesNote(proteinId: Id | undefined): string {
    const mine = recipes.find(({ protein }) => protein.id === proteinId)?.recipes.length ?? 0
    return mine === 0 ? 'No recipes yet' : count(mine, 'recipe')
  }

  /** What every row shows. No row can take more days than are left to share out. */
  const rowProps = (row: Group) => ({
    label: groupLabel(doc, row),
    days: row.count,
    max: row.count + Math.max(left, 0),
    onDays: (next: number) =>
      onRows(rows.map((other) => (other === row ? { ...row, count: next } : other))),
  })

  function remove(row: Group) {
    onRows(rows.filter((other) => other !== row))
    // The row takes its button with it, so the focus moves to the button under the rows.
    addGroupButton.current?.focus()
  }

  return (
    <>
      <div className="flex animate-fade-in flex-col gap-4">
        <StepSection title="How many days of each protein?" headingRef={headingRef}>
          <p className="text-ink-muted">
            {count(days - carried, 'dinner')} to share out
            {carried > 0 && ` (${carried} ${carried === 1 ? 'is' : 'are'} carried over)`}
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
          {proteins.length > 0 && (
            <Card className="py-1">
              <ul role="list" aria-label="Proteins" className="divide-y divide-line">
                {proteins.map((row) => (
                  <DaysRow key={row.id} {...rowProps(row)} note={recipesNote(row.proteinIds[0])} />
                ))}
              </ul>
            </Card>
          )}
          {eitherOr.length > 0 && (
            <Card className="py-1">
              <ul role="list" aria-label="Either-or groups" className="divide-y divide-line">
                {eitherOr.map((row) => (
                  <DaysRow key={row.id} {...rowProps(row)} onRemove={() => remove(row)} />
                ))}
              </ul>
            </Card>
          )}

          <AddEitherOrGroup
            buttonRef={addGroupButton}
            taken={eitherOr}
            // A new group takes the days that are left, and one day when none are.
            days={Math.max(left, 1)}
            onAdd={(group) => onRows([...rows, group])}
          />
        </StepSection>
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
