import type { ComponentProps } from 'react'
import { cx } from './cx'

export interface CardProps extends ComponentProps<'div'> {
  /** No padding, and content such as a photo is clipped to the rounded corners. */
  flush?: boolean
}

/** A rounded surface with a soft shadow that lifts its content off the page. */
export function Card({ flush = false, className, ...rest }: CardProps) {
  return (
    <div
      {...rest}
      className={cx(
        'rounded-card bg-surface shadow-card',
        flush ? 'overflow-hidden' : 'p-4',
        className,
      )}
    />
  )
}
