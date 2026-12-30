import { Minus, Plus } from 'lucide-react'
import { cx } from './cx'
import { IconButton } from './IconButton'

export interface StepperProps {
  /** What is being counted, for example "Chicken days". */
  label: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  className?: string
}

/** A whole number with a minus and a plus button. The buttons switch off at min and max. */
export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = Infinity,
  className,
}: StepperProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cx('inline-flex items-center gap-1', className)}
    >
      <IconButton
        icon={Minus}
        variant="secondary"
        aria-label={`${label}: one less`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      />
      <span
        aria-live="polite"
        className="min-w-[3ch] text-center text-lg font-extrabold tabular-nums"
      >
        {/* A new key for each value, so the changed number rises into place. */}
        <span key={value} className="inline-block motion-safe:animate-rise">
          {value}
        </span>
      </span>
      <IconButton
        icon={Plus}
        variant="secondary"
        aria-label={`${label}: one more`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      />
    </div>
  )
}
