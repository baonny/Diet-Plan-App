import { CircleCheck, TriangleAlert } from 'lucide-react'
import { cx } from '../../ui/cx'
import { daysLeftWords } from './words'

interface DaysCounterProps {
  /** Lets the button it explains point at it. */
  id: string
  /** How many days the plan has. */
  days: number
  /** How many of them have no protein yet. Below zero when too many were handed out. */
  left: number
  className?: string
}

/** Says how the days add up so far. Read out whenever it changes. */
export function DaysCounter({ id, days, left, className }: DaysCounterProps) {
  return (
    <p
      id={id}
      role="status"
      className={cx(
        'flex items-center gap-2 font-bold',
        left === 0 && 'text-on-accent-soft',
        left < 0 && 'text-danger',
        className,
      )}
    >
      {left === 0 && <CircleCheck aria-hidden className="size-5 shrink-0 text-accent" />}
      {left < 0 && <TriangleAlert aria-hidden className="size-5 shrink-0" />}
      {daysLeftWords(days, left)}
    </p>
  )
}
