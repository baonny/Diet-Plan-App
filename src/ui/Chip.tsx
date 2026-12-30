import type { ComponentProps } from 'react'
import { cx } from './cx'

const tones = {
  default: 'bg-primary-soft text-on-primary-soft',
  muted: 'border border-edge text-ink-muted',
}

export interface ChipProps extends ComponentProps<'span'> {
  /** `muted` is the quieter, outlined look for a supplemental or removed protein. */
  tone?: keyof typeof tones
}

/** A small label, such as a protein's name. */
export function Chip({ tone = 'default', className, ...rest }: ChipProps) {
  return (
    <span
      {...rest}
      className={cx(
        'inline-flex min-h-7 items-center rounded-full px-2.5 text-sm font-bold whitespace-nowrap',
        tones[tone],
        className,
      )}
    />
  )
}
