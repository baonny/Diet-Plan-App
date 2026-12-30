import { useState } from 'react'
import { cx } from './cx'

const sizes = {
  md: 'size-14 text-xs',
  lg: 'size-24 text-2xl',
}

export interface ProgressRingProps {
  /** What is being counted, for example "Dishes cooked". Read out with the numbers. */
  label: string
  value: number
  max: number
  size?: keyof typeof sizes
  className?: string
}

/** True once `flag` has turned on while on screen. A ring that starts out full stays still. */
function useTurnedOn(flag: boolean): boolean {
  const [seen, setSeen] = useState(flag)
  const [turnedOn, setTurnedOn] = useState(false)
  if (flag !== seen) {
    setSeen(flag)
    setTurnedOn(flag)
  }
  return turnedOn
}

/** A ring that fills as `value` nears `max`, with "value/max" in the middle. */
export function ProgressRing({ label, value, max, size = 'md', className }: ProgressRingProps) {
  const filled = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0
  // After a sync a group can hold more dishes than it has days: the ring says so in red.
  const over = value > max
  const justFilled = useTurnedOn(filled === 1)

  return (
    <div
      role="img"
      aria-label={`${label}: ${value} of ${max}`}
      className={cx(
        'relative inline-flex shrink-0 items-center justify-center',
        sizes[size],
        justFilled && 'motion-safe:animate-swell',
        className,
      )}
    >
      <svg
        aria-hidden
        viewBox="0 0 36 36"
        fill="none"
        strokeWidth={4}
        className="absolute inset-0 -rotate-90"
      >
        <circle cx={18} cy={18} r={16} className="stroke-line" />
        <circle
          cx={18}
          cy={18}
          r={16}
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - filled}
          strokeLinecap="round"
          className={cx(
            'motion-safe:transition-[stroke-dashoffset] motion-safe:duration-300 motion-safe:ease-out',
            over ? 'stroke-danger' : 'stroke-accent',
            filled === 0 && 'opacity-0',
          )}
        />
      </svg>
      <span aria-hidden className={cx('font-extrabold tabular-nums', over && 'text-danger')}>
        {value}/{max}
      </span>
    </div>
  )
}
