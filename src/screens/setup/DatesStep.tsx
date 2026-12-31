import { useState, type Ref } from 'react'
import { useDoc } from '../../app/store'
import { formatDay, planDays, planEnd } from '../../core/dates'
import { planLabel, planLastDay, plansNewestFirst } from '../../core/plans'
import type { IsoDate, PlanKind } from '../../core/types'
import { Banner } from '../../ui/Banner'
import { Button } from '../../ui/Button'
import { cx } from '../../ui/cx'
import { Field, fieldInput } from '../../ui/Field'
import { Section } from '../../ui/Section'
import { SegmentedControl } from '../../ui/SegmentedControl'
import { BottomBar } from '../../ui/BottomBar'
import { canStartOn, FIRST_START, LAST_START, startDateError } from './startDate'
import { count } from './words'

const LENGTHS: { value: PlanKind; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
]

interface DatesStepProps {
  headingRef: Ref<HTMLHeadingElement>
  kind: PlanKind
  /** As the date field has it: empty while no date is chosen. */
  startDate: IsoDate
  onKind: (kind: PlanKind) => void
  onStartDate: (startDate: IsoDate) => void
  onNext: () => void
}

/** The first step of a new plan: how long it is and when it starts. */
export function DatesStep({
  headingRef,
  kind,
  startDate,
  onKind,
  onStartDate,
  onNext,
}: DatesStepProps) {
  const doc = useDoc()
  // A year that cannot be right is pointed out once the field is left, not while it is typed.
  const [typingDate, setTypingDate] = useState(false)
  const ready = canStartOn(startDate)
  const lastDay = ready ? planEnd(kind, startDate) : ''
  const overlapping = plansNewestFirst(doc).find(
    (plan) => ready && plan.startDate <= lastDay && planLastDay(plan) >= startDate,
  )

  return (
    <>
      <div className="flex animate-fade-in flex-col gap-4">
        <Section title="How long is this plan?" headingRef={headingRef}>
          <SegmentedControl label="Plan length" options={LENGTHS} value={kind} onChange={onKind} />
          <p className="text-ink-muted">
            {kind === 'week' ? '7 dinners' : 'One dinner a day until the same date next month'}
          </p>
        </Section>

        <Section title="When does it start?">
          <Field label="Start date" error={typingDate ? undefined : startDateError(startDate)}>
            {(control) => (
              <input
                {...control}
                type="date"
                min={FIRST_START}
                max={LAST_START}
                value={startDate}
                onChange={(event) => onStartDate(event.target.value)}
                onFocus={() => setTypingDate(true)}
                onBlur={() => setTypingDate(false)}
                className={cx(fieldInput, 'min-h-12')}
              />
            )}
          </Field>
          <p role="status" className="font-bold">
            {ready && summary(kind, startDate)}
          </p>
          {overlapping !== undefined && (
            <Banner>
              Your plan {planLabel(overlapping)} covers some of these days too. That&apos;s fine:
              both stay.
            </Banner>
          )}
        </Section>
      </div>

      <BottomBar endsContentOnDesktop>
        <div className="flex justify-end">
          {/* Wide enough on a wide screen for its reason to stay on one line. */}
          <Button
            className="w-full md:w-auto md:min-w-40"
            disabled={!ready}
            disabledReason="Choose a start date."
            onClick={onNext}
          >
            Next
          </Button>
        </div>
      </BottomBar>
    </>
  )
}

/** The first and last day of the plan and how many dinners it holds. */
function summary(kind: PlanKind, startDate: IsoDate): string {
  const lastDay = planEnd(kind, startDate)
  const dinners = count(planDays(kind, startDate), 'dinner')
  return `${formatDay(startDate)} – ${formatDay(lastDay)} · ${dinners}`
}
