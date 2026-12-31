import { useId, type Ref } from 'react'
import { useDoc } from '../../app/store'
import { useToday } from '../../app/today'
import { formatDay, planDays } from '../../core/dates'
import { hasEnded, planLabel, planLastDay, uncookedDishes } from '../../core/plans'
import type { Id, IsoDate, Plan, PlanKind } from '../../core/types'
import { Banner } from '../../ui/Banner'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Checkbox } from '../../ui/Checkbox'
import { Chip } from '../../ui/Chip'
import { BottomBar } from './BottomBar'
import { dishRows } from './dishRows'
import { StepSection } from './StepSection'
import { carryWords } from './words'

/** What becomes of the dishes the plan before never cooked, once the new plan is created. */
export interface Carry {
  /** These move into the new plan. */
  carryOver: Id[]
  /** These are taken off the old plan. */
  drop: Id[]
}

interface CarryOverStepProps {
  headingRef: Ref<HTMLHeadingElement>
  /** The plan the dishes were left in. */
  from: Plan
  /** The new plan. */
  kind: PlanKind
  startDate: IsoDate
  /** The ticked dishes, or undefined while the boxes are as the step first showed them. */
  ticks: Id[] | undefined
  onTicks: (ticks: Id[]) => void
  onBack: () => void
  onDecide: (carry: Carry) => void
}

/** The step that asks which dishes left over from the plan before move into the new one. */
export function CarryOverStep({
  headingRef,
  from,
  kind,
  startDate,
  ticks,
  onTicks,
  onBack,
  onDecide,
}: CarryOverStepProps) {
  const doc = useDoc()
  const today = useToday()
  const roomId = useId()

  const rows = dishRows(doc, uncookedDishes(doc, from.id))
  const ids = rows.map(({ dish }) => dish.id)
  const room = planDays(kind, startDate)
  const ended = hasEnded(from, today)
  // A plan that is over starts with everything ticked, as far as the new plan has room.
  const ticked = ticks ?? (ended ? ids.slice(0, room) : [])
  const moving = ids.filter((id) => ticked.includes(id))
  const leaving = ids.filter((id) => !ticked.includes(id))
  const full = moving.length >= room

  return (
    <>
      <div className="flex animate-fade-in flex-col gap-4">
        <StepSection title={`Dishes you didn't cook in ${planLabel(from)}`} headingRef={headingRef}>
          {!ended && (
            <Banner>
              That plan runs until {formatDay(planLastDay(from))}, so you may still cook these.
            </Banner>
          )}
          <Card className="py-1">
            <ul role="list" className="divide-y divide-line">
              {rows.map(({ dish, name, protein }) => {
                const isTicked = moving.includes(dish.id)
                return (
                  <li key={dish.id}>
                    <Checkbox
                      className="w-full py-1.5"
                      checked={isTicked}
                      disabled={full && !isTicked}
                      aria-describedby={full && !isTicked ? roomId : undefined}
                      onChange={(event) =>
                        onTicks(
                          event.target.checked
                            ? [...moving, dish.id]
                            : moving.filter((id) => id !== dish.id),
                        )
                      }
                    >
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-bold">{name}</span>
                        {protein !== null && <Chip>{protein}</Chip>}
                      </span>
                    </Checkbox>
                  </li>
                )
              })}
            </ul>
          </Card>
          {full && leaving.length > 0 && (
            <p id={roomId} className="font-bold">
              A {kind} has room for {room} dishes.
            </p>
          )}
          <p className="text-ink-muted">
            Ticked dishes move into the new plan and each uses one of its {room} days. The others
            are taken off the old plan.
          </p>
        </StepSection>
      </div>

      <BottomBar endsContentOnDesktop>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={onBack}>
            Back
          </Button>
          <Button
            variant="ghost"
            className="flex-1 md:ml-auto md:flex-none"
            onClick={() => onDecide({ carryOver: [], drop: [] })}
          >
            <span className="text-balance">Skip: leave them where they are</span>
          </Button>
          <Button
            className="w-full md:w-auto"
            onClick={() => onDecide({ carryOver: moving, drop: leaving })}
          >
            {carryWords(moving.length, leaving.length)}
          </Button>
        </div>
      </BottomBar>
    </>
  )
}
