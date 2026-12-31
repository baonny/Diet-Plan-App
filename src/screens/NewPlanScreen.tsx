import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useDispatch, useDoc } from '../app/store'
import { useToday } from '../app/today'
import {
  carrySource,
  createPlan,
  defaultStartDate,
  plansNewestFirst,
  suggestedGroups,
  uncookedDishes,
} from '../core/plans'
import type { Group, Id, IsoDate, PlanKind } from '../core/types'
import { PageHeader } from '../ui/PageHeader'
import { useToast } from '../ui/useToast'
import { CarryOverStep, type Carry } from './setup/CarryOverStep'
import { DatesStep } from './setup/DatesStep'
import { ProteinsStep } from './setup/ProteinsStep'
import { rowsToSave, startingRows } from './setup/rows'
import { canStartOn } from './setup/startDate'

type Step = 'dates' | 'carry' | 'proteins'

/** What the browser's history keeps for each step after the first, so that Back leads to it. */
interface Place {
  /** The setup the entry belongs to. An entry left by an earlier setup shows the first step. */
  setup: Id
  step: Step
  /** How many entries this one lies after the setup's first. */
  stepsIn: number
}

const NOTHING_CARRIED: Carry = { carryOver: [], drop: [] }

const newId = () => crypto.randomUUID()

/** Makes a plan in short steps. Nothing is saved before [Create plan]. */
export function NewPlanScreen() {
  const doc = useDoc()
  const today = useToday()
  const dispatch = useDispatch()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [setup] = useState(newId)
  // A new plan starts out as long as the latest one.
  const [kind, setKind] = useState<PlanKind>(() => plansNewestFirst(doc)[0]?.kind ?? 'week')
  // As the date field has it: it can be empty, or have a year that is still being typed.
  const [startDate, setStartDate] = useState<IsoDate>(() => defaultStartDate(doc, today))
  // The boxes ticked on the carry-over step, once the user has changed one.
  const [ticks, setTicks] = useState<Id[]>()
  // What creating the plan does with the dishes the plan before never cooked.
  const [carry, setCarry] = useState(NOTHING_CARRIED)
  // The rows of the proteins step, with what they were suggested from.
  const [shares, setShares] = useState<{ basis: string; suggested: Group[]; rows: Group[] }>()

  // The carry-over step is only there when the plan before left dishes behind.
  const from = canStartOn(startDate) ? carrySource(doc, startDate, today) : null
  const toCarry = from === null ? [] : uncookedDishes(doc, from.id)
  const hasCarryStep = toCarry.length > 0
  const steps: Step[] = hasCarryStep ? ['dates', 'carry', 'proteins'] : ['dates', 'proteins']
  // A dish that was cooked or removed since it was chosen (on the other device, say) stays out.
  const carryOver = carry.carryOver.filter((id) => toCarry.some((dish) => dish.id === id))

  const basisOf = (carried: Id[]) => [kind, startDate, ...carried].join(' ')
  const place = location.state as Place | null
  const mine = place?.setup === setup ? place : null
  const step = mine?.step ?? 'dates'
  // The last step needs counts that were suggested for these dates and these carried dishes.
  const ready = step !== 'proteins' || shares?.basis === basisOf(carry.carryOver)
  const current = steps.includes(step) && ready ? step : 'dates'

  // Every move to another step starts at the top, with the focus on the step's heading.
  const heading = useRef<HTMLHeadingElement>(null)
  const shown = useRef(current)
  useEffect(() => {
    if (shown.current === current) return
    shown.current = current
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [current])

  /** Each step is an entry in the browser's history, so its Back button goes one step back. */
  function goTo(next: Step) {
    const state: Place = { setup, step: next, stepsIn: (mine?.stepsIn ?? 0) + 1 }
    void navigate('/plans/new', { state })
  }

  /** Opens the last step. Its counts start afresh when what they were suggested from changed. */
  function openProteins(decided: Carry) {
    const basis = basisOf(decided.carryOver)
    if (shares?.basis !== basis) {
      const suggested = suggestedGroups(doc, kind, startDate, decided.carryOver, newId)
      setShares({ basis, suggested, rows: startingRows(doc, suggested, newId) })
    }
    setCarry(decided)
    goTo('proteins')
  }

  function create(rows: Group[], suggested: Group[]) {
    const id = newId()
    const groups = rowsToSave(rows, suggested)
    const undo = dispatch(createPlan({ id, kind, startDate, groups, carryOver, drop: carry.drop }))
    toast({ message: 'Plan saved', tone: 'success', action: { label: 'Undo', onAction: undo } })
    // The new plan takes the place of the whole setup in the history, so Back does not lead
    // into a finished setup: first back to the setup's first entry, then that one is replaced.
    const openPlan = () => void navigate(`/plans/${id}/pick`, { replace: true })
    const stepsIn = mine?.stepsIn ?? 0
    if (stepsIn === 0) return openPlan()
    window.addEventListener('popstate', openPlan, { once: true })
    void navigate(-stepsIn)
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
          onBack={() => void navigate(-1)}
          onDecide={openProteins}
        />
      )}

      {current === 'proteins' && shares !== undefined && (
        <ProteinsStep
          headingRef={heading}
          kind={kind}
          startDate={startDate}
          carried={carryOver.length}
          rows={shares.rows}
          onRows={(rows) => setShares({ ...shares, rows })}
          onBack={() => void navigate(-1)}
          onCreate={() => create(shares.rows, shares.suggested)}
        />
      )}
    </>
  )
}
