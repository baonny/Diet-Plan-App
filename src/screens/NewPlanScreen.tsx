import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useDispatch, useDoc } from '../app/store'
import { useToday } from '../app/today'
import {
  carrySource,
  createPlan,
  defaultStartDate,
  suggestedGroups,
  uncookedDishes,
} from '../core/plans'
import type { Group, Id, IsoDate, PlanKind } from '../core/types'
import { PageHeader } from '../ui/PageHeader'
import { useToast } from '../ui/useToast'
import { CarryOverStep, type Carry } from './setup/CarryOverStep'
import { DatesStep } from './setup/DatesStep'
import { ProteinsStep } from './setup/ProteinsStep'
import { startingRows } from './setup/rows'
import { canStartOn } from './setup/startDate'

type Step = 'dates' | 'carry' | 'proteins'

const NOTHING_CARRIED: Carry = { carryOver: [], drop: [] }

const newId = () => crypto.randomUUID()

/** Makes a plan in short steps. Nothing is saved before [Create plan]. */
export function NewPlanScreen() {
  const doc = useDoc()
  const today = useToday()
  const dispatch = useDispatch()
  const toast = useToast()
  const navigate = useNavigate()

  const [kind, setKind] = useState<PlanKind>('week')
  // As the date field has it: it can be empty, or have a year that is still being typed.
  const [startDate, setStartDate] = useState<IsoDate>(() => defaultStartDate(doc, today))
  const [step, setStep] = useState<Step>('dates')
  // The boxes ticked on the carry-over step, once the user has changed one.
  const [ticks, setTicks] = useState<Id[]>()
  // What creating the plan does with the dishes the plan before never cooked.
  const [carry, setCarry] = useState(NOTHING_CARRIED)
  // The rows of the proteins step, with what they were suggested from.
  const [shares, setShares] = useState<{ basis: string; rows: Group[] }>()

  // The carry-over step is only there when the plan before left dishes behind.
  const from = canStartOn(startDate) ? carrySource(doc, startDate, today) : null
  const hasCarryStep = from !== null && uncookedDishes(doc, from.id).length > 0
  const steps: Step[] = hasCarryStep ? ['dates', 'carry', 'proteins'] : ['dates', 'proteins']
  const current = steps.includes(step) ? step : 'dates'

  // Every move to another step starts at the top, with the focus on the step's heading.
  const heading = useRef<HTMLHeadingElement>(null)
  const [moves, setMoves] = useState(0)
  useEffect(() => {
    if (moves === 0) return
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [moves])

  function goTo(next: Step) {
    setStep(next)
    setMoves(moves + 1)
  }

  /** Opens the last step. Its counts start afresh when what they were suggested from changed. */
  function openProteins(decided: Carry) {
    const basis = [kind, startDate, ...decided.carryOver].join(' ')
    if (shares?.basis !== basis) {
      const suggested = suggestedGroups(doc, kind, startDate, decided.carryOver, newId)
      setShares({ basis, rows: startingRows(doc, suggested, newId) })
    }
    setCarry(decided)
    goTo('proteins')
  }

  function create(groups: Group[]) {
    const id = newId()
    const undo = dispatch(createPlan({ id, kind, startDate, groups, ...carry }))
    toast({ message: 'Plan saved', tone: 'success', action: { label: 'Undo', onAction: undo } })
    // Replaces the setup in the history, so Back does not lead into a finished setup.
    navigate(`/plans/${id}/pick`, { replace: true })
  }

  return (
    <>
      <PageHeader
        title="New plan"
        subtitle={`Step ${steps.indexOf(current) + 1} of ${steps.length}`}
        back={{ to: '/', label: 'Plan' }}
      />

      {current === 'dates' && (
        <DatesStep
          headingRef={heading}
          kind={kind}
          startDate={startDate}
          // Other dates can mean other dishes to carry over, and another number of days for them.
          onKind={(next) => {
            setKind(next)
            setTicks(undefined)
          }}
          onStartDate={(next) => {
            setStartDate(next)
            setTicks(undefined)
          }}
          onNext={() => (hasCarryStep ? goTo('carry') : openProteins(NOTHING_CARRIED))}
        />
      )}

      {current === 'carry' && from !== null && (
        <CarryOverStep
          headingRef={heading}
          from={from}
          kind={kind}
          startDate={startDate}
          ticks={ticks}
          onTicks={setTicks}
          onBack={() => goTo('dates')}
          onDecide={openProteins}
        />
      )}

      {current === 'proteins' && shares !== undefined && (
        <ProteinsStep
          headingRef={heading}
          kind={kind}
          startDate={startDate}
          carried={carry.carryOver.length}
          rows={shares.rows}
          onRows={(rows) => setShares({ ...shares, rows })}
          onBack={() => goTo(hasCarryStep ? 'carry' : 'dates')}
          onCreate={() => create(shares.rows.filter((row) => row.count > 0))}
        />
      )}
    </>
  )
}
