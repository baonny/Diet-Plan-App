import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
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

/**
 * A whole number with a minus and a plus button. The number can also be typed over, or moved
 * with the arrow keys. The buttons switch off at min and max, and a typed number stays
 * between the two.
 */
export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = Infinity,
  className,
}: StepperProps) {
  // True while the box was emptied to type a new number. It then shows nothing, not `value`.
  const [emptied, setEmptied] = useState(false)

  function setTyped(text: string) {
    const digits = text.replace(/\D/g, '')
    setEmptied(digits === '')
    const typed = Math.min(Math.max(Number(digits), min), max, Number.MAX_SAFE_INTEGER)
    if (typed !== value) onChange(typed)
  }

  return (
    <div
      role="group"
      aria-label={label}
      className={cx('inline-flex items-center gap-2', className)}
    >
      <IconButton
        icon={Minus}
        variant="secondary"
        aria-label={`${label}: one less`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      />
      <span className="group/number relative flex h-11 min-w-11 items-center justify-center rounded-control bg-tint px-1 text-lg font-extrabold tabular-nums">
        {/* Read out on every change. Out of sight while the box is typed in and shows it. */}
        <span aria-live="polite" className="group-focus-within/number:opacity-0">
          {/* A new key for each value, so the changed number rises into place. */}
          <span key={value} className="inline-block motion-safe:animate-rise">
            {value}
          </span>
        </span>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={label}
          value={emptied ? '' : value}
          onFocus={(event) => event.target.select()}
          onBlur={() => setEmptied(false)}
          // Anything but a digit is refused before it gets in, so the number stays as it is.
          onBeforeInput={(event) => {
            if (/\D/.test(event.data ?? '')) event.preventDefault()
          }}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            const step = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0
            if (step === 0) return
            // Without this the arrow would also move the cursor to the start or the end.
            event.preventDefault()
            setEmptied(false)
            if (value + step >= min && value + step <= max) onChange(value + step)
          }}
          className="absolute inset-0 size-full rounded-control bg-transparent text-center opacity-0 focus:opacity-100"
        />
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
