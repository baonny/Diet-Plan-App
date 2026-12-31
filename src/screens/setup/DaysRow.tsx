import { Trash2 } from 'lucide-react'
import { cx } from '../../ui/cx'
import { IconButton } from '../../ui/IconButton'
import { Stepper } from '../../ui/Stepper'

interface DaysRowProps {
  /** The protein, or the either-or group in words. */
  label: string
  /** A quiet second line under the label. */
  note?: string
  days: number
  /** The fewest days this row can have: none, unless it already holds dishes. */
  min?: number
  /** The most days this row can have. */
  max: number
  onDays: (days: number) => void
  /** Given for an either-or group, which can be removed again. */
  onRemove?: () => void
}

/** One line of the proteins step: what gets the days, and how many. */
export function DaysRow({ label, note, days, min, max, onDays, onRemove }: DaysRowProps) {
  return (
    <li className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 py-2">
      <div className="min-w-0 flex-1 basis-24">
        <p className="font-bold">{label}</p>
        {note !== undefined && <p className="text-sm text-ink-muted">{note}</p>}
      </div>
      {onRemove !== undefined && (
        <IconButton icon={Trash2} aria-label={`Remove the group ${label}`} onClick={onRemove} />
      )}
      <Stepper
        label={`${label} days`}
        value={days}
        min={min}
        max={max}
        onChange={onDays}
        // On a phone a group's stepper goes under its longer label, in line with the others.
        className={cx(onRemove !== undefined && 'max-md:basis-full max-md:justify-end')}
      />
    </li>
  )
}
