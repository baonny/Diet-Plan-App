import { SlidersHorizontal } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useDispatch, useDoc } from '../../app/store'
import { carriedDishes, groupDishes } from '../../core/dishes'
import { canChangeGroups, changePlanGroups, daysLeft, planLength } from '../../core/plans'
import type { Group, Plan } from '../../core/types'
import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'
import { useToast } from '../../ui/useToast'
import { AddGroupButton, EitherOrPicker } from '../setup/AddEitherOrGroup'
import { DaysCounter } from '../setup/DaysCounter'
import { DaysRows } from '../setup/DaysRows'
import { isEitherOr, planRows, sameDays } from '../setup/rows'
import { RowButton } from './RowLink'
import { useStepFocus } from './useStepFocus'

const newId = () => crypto.randomUUID()

/** The row that opens "Change the days", and the sheet that moves a plan's days between its proteins. */
export function ChangeDays({ plan }: { plan: Plan }) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  const counterId = useId()
  const addGroupButton = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  // The days as the sheet has them. Nothing is saved before [Save].
  const [rows, setRows] = useState<Group[]>([])
  // True while the sheet puts an either-or group together instead of showing the days.
  const [addingGroup, setAddingGroup] = useState(false)
  const content = useStepFocus(addingGroup)
  const days = planLength(plan)
  const left = daysLeft(plan.kind, plan.startDate, rows, carriedDishes(doc, plan.id).length)

  function start() {
    setRows(planRows(doc, plan.groups, newId))
    setAddingGroup(false)
    setOpen(true)
  }

  function save() {
    setOpen(false)
    if (sameDays(rows, plan.groups)) return
    const undo = dispatch(changePlanGroups(plan.id, rows))
    toast({ message: 'Plan changed', tone: 'success', action: { label: 'Undo', onAction: undo } })
  }

  return (
    <>
      <RowButton icon={SlidersHorizontal} label="Change the days" onClick={start} />
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={addingGroup ? 'Either-or group' : 'Change the days'}
        footer={
          addingGroup ? (
            <Button variant="secondary" onClick={() => setAddingGroup(false)}>
              Back
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <DaysCounter
                id={counterId}
                days={days}
                left={left}
                className="min-w-0 flex-1 basis-40"
              />
              {/* While the button is off the counter is its reason, so that is not written twice. */}
              <Button
                disabled={!canChangeGroups(doc, plan, rows)}
                aria-describedby={counterId}
                onClick={save}
              >
                Save
              </Button>
            </div>
          )
        }
      >
        <div ref={content} className="flex flex-col gap-3">
          {addingGroup ? (
            <EitherOrPicker
              taken={rows.filter(isEitherOr)}
              // A new group takes the days that are left, and one day when none are.
              days={Math.max(left, 1)}
              onAdd={(group) => {
                setRows([...rows, group])
                setAddingGroup(false)
              }}
            />
          ) : (
            <>
              <p data-autofocus tabIndex={-1} className="text-ink-muted outline-none">
                To give a protein more days, first take a day off another. The plan keeps its {days}{' '}
                days.
              </p>
              <DaysRows
                rows={rows}
                onRows={setRows}
                left={left}
                heldBy={(row) => groupDishes(doc, plan.id, row.id).length}
                addGroupButton={addGroupButton}
              />
              <AddGroupButton ref={addGroupButton} onClick={() => setAddingGroup(true)} />
            </>
          )}
        </div>
      </Sheet>
    </>
  )
}
