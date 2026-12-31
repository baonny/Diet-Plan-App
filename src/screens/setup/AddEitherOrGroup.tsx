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

interface AddGroupButtonProps {
  /** The button itself, so the focus can be sent to it. */
  ref: Ref<HTMLButtonElement>
  onClick: () => void
}

/** The button that starts an either-or group. Off while there are too few proteins for one. */
export function AddGroupButton({ ref, onClick }: AddGroupButtonProps) {
  const doc = useDoc()
  return (
    <Button
      ref={ref}
      variant="secondary"
      icon={Plus}
      className="self-start"
      disabled={activeProteins(doc).length < 2}
      disabledReason="This needs two proteins or more."
      onClick={onClick}
    >
      Add an either-or group
    </Button>
  )
}

interface EitherOrPickerProps {
  /** The either-or groups the plan has so far. */
  taken: Group[]
  /** How many days a new group starts with. */
  days: number
  onAdd: (group: Group) => void
}

/** Puts an either-or group together: the proteins to pick from, and the button that adds it. */
export function EitherOrPicker({ taken, days, onAdd }: EitherOrPickerProps) {
  const doc = useDoc()
  // In the order they were picked, which is the order the group names them in.
  const [picked, setPicked] = useState<Id[]>([])

  let problem: string | undefined
  if (picked.length < 2) problem = 'Pick at least two.'
  else if (taken.some((group) => sameProteins(group.proteinIds, picked))) {
    problem = 'You already have this group.'
  }

  return (
    <div className="flex flex-col gap-4">
      <fieldset data-autofocus tabIndex={-1} className="outline-none">
        <legend className="text-ink-muted">
          Pick two or more proteins. Any of them can fill these days.
        </legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {activeProteins(doc).map(({ id, name }) => (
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
      <p role="status" className="font-bold">
        {picked.length === 0
          ? 'No proteins picked yet'
          : groupLabel(doc, { id: '', proteinIds: picked, count: days })}
      </p>
      <Button
        className="w-full"
        disabled={problem !== undefined}
        disabledReason={problem}
        onClick={() => onAdd({ id: crypto.randomUUID(), proteinIds: picked, count: days })}
      >
        Add group
      </Button>
    </div>
  )
}

interface AddEitherOrGroupProps extends EitherOrPickerProps {
  /** The button itself, so the step can send the focus to it. */
  buttonRef: Ref<HTMLButtonElement>
}

/** The button that adds an either-or group, and the sheet that puts the group together. */
export function AddEitherOrGroup({ buttonRef, taken, days, onAdd }: AddEitherOrGroupProps) {
  const [open, setOpen] = useState(false)
  // Counts the times the sheet was opened: each time it starts with nothing picked.
  const [opened, setOpened] = useState(0)

  return (
    <>
      <AddGroupButton
        ref={buttonRef}
        onClick={() => {
          setOpened(opened + 1)
          setOpen(true)
        }}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title="Either-or group">
        <EitherOrPicker
          key={opened}
          taken={taken}
          days={days}
          onAdd={(group) => {
            onAdd(group)
            setOpen(false)
          }}
        />
      </Sheet>
    </>
  )
}
