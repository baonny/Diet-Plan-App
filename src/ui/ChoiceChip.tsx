import { Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { cx } from './cx'

export interface ChoiceChipProps {
  /** `radio` for one choice out of a set (give the whole set the same `name`), `checkbox` for any number. */
  type: 'radio' | 'checkbox'
  name?: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  className?: string
  children: ReactNode
}

/** A chip that can be chosen, such as a protein. A chosen chip is filled and shows a tick. */
export function ChoiceChip({
  type,
  name,
  checked,
  onChange,
  disabled,
  className,
  children,
}: ChoiceChipProps) {
  return (
    <label
      aria-disabled={disabled}
      className={cx(
        'pressable inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-4 font-bold text-ink inset-ring-[1.5px] inset-ring-edge ring-within has-checked:bg-primary-soft has-checked:text-on-primary-soft has-checked:inset-ring-primary',
        className,
      )}
    >
      <input
        type={type}
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="sr-only"
      />
      {checked && <Check aria-hidden className="size-4 shrink-0" strokeWidth={3} />}
      {children}
    </label>
  )
}
