import { Plus } from 'lucide-react'
import { useState, type Ref } from 'react'
import { useDoc } from '../../app/store'
import { groupLabel } from '../../core/plans'
import { activeProteins } from '../../core/proteins'
import type { Group, Id } from '../../core/types'
import { Button } from '../../ui/Button'
import { ChoiceChip } from '../../ui/ChoiceChip'
import { Sheet } from '../../ui/Sheet'
import { sameProteins } from './rows'

interface AddEitherOrGroupProps {
  /** The button itself, so the step can send the focus to it. */
  buttonRef: Ref<HTMLButtonElement>
  /** The either-or groups the plan has so far. */
  taken: Group[]
  /** How many days a new group starts with. */
  days: number
  onAdd: (group: Group) => void
}

/** The button that adds an either-or group, and the sheet that puts the group together. */
export function AddEitherOrGroup({ buttonRef, taken, days, onAdd }: AddEitherOrGroupProps) {
  const doc = useDoc()
  const proteins = activeProteins(doc)
  const [open, setOpen] = useState(false)
  // In the order they were picked, which is the order the group names them in.
  const [picked, setPicked] = useState<Id[]>([])

  let problem: string | undefined
  if (picked.length < 2) problem = 'Pick at least two.'
  else if (taken.some((group) => sameProteins(group.proteinIds, picked))) {
    problem = 'You already have this group.'
  }

  // The sheet still shows these picks while it slides away, and starts empty the next time.
  function close() {
    setOpen(false)
    setPicked([])
  }

  function add() {
    onAdd({ id: crypto.randomUUID(), proteinIds: picked, count: days })
    close()
  }

  return (
    <>
      <Button
        ref={buttonRef}
        variant="secondary"
        icon={Plus}
        className="self-start"
        disabled={proteins.length < 2}
        disabledReason="This needs two proteins or more."
        onClick={() => setOpen(true)}
      >
        Add an either-or group
      </Button>

      <Sheet
        open={open}
        onClose={close}
        title="Either-or group"
        footer={
          <Button
            className="w-full"
            disabled={problem !== undefined}
            disabledReason={problem}
            onClick={add}
          >
            Add group
          </Button>
        }
      >
        <fieldset data-autofocus tabIndex={-1} className="outline-none">
          <legend className="text-ink-muted">
            Pick two or more proteins. Any of them can fill these days.
          </legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {proteins.map(({ id, name }) => (
              <ChoiceChip
                key={id}
                type="checkbox"
                checked={picked.includes(id)}
                onChange={(checked) =>
                  setPicked(checked ? [...picked, id] : picked.filter((other) => other !== id))
                }
              >
                {name}
              </ChoiceChip>
            ))}
          </div>
        </fieldset>
        <p role="status" className="mt-4 font-bold">
          {picked.length === 0
            ? 'No proteins picked yet'
            : groupLabel(doc, { id: '', proteinIds: picked, count: days })}
        </p>
      </Sheet>
    </>
  )
}
