import { useId } from 'react'
import { cx } from './cx'

export interface SegmentedControlProps<T extends string> {
  /** Names the group for screen readers, for example "Plan length". */
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  className?: string
}

/** A row of choices where exactly one is picked. Arrow keys move the choice. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: SegmentedControlProps<T>) {
  const name = useId()
  const picked = options.findIndex((option) => option.value === value)

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx('relative grid rounded-full bg-tint', className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {picked >= 0 && (
        // The thumb sits 4px inside the track and slides to the picked option.
        <span
          aria-hidden
          className="absolute inset-y-1 left-1 rounded-full border-[1.5px] border-edge bg-surface shadow-card transition-pop"
          style={{
            width: `calc((100% - 0.5rem) / ${options.length})`,
            translate: `${picked * 100}%`,
          }}
        />
      )}
      {options.map((option) => (
        <label
          key={option.value}
          className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-full px-3 text-center text-sm leading-tight font-bold text-ink-muted ring-within hover:text-ink has-checked:text-ink"
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </div>
  )
}
