import type { MouseEvent } from 'react'
import { cx } from './cx'

/* What Button, ButtonLink and IconButton share. */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ghost-danger'
export type ButtonSize = 'md' | 'lg'

/** The resting colours of each kind of button. Hover, press and disabled come from `pressable`. */
export const buttonColours: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary',
  secondary: 'bg-surface text-primary inset-ring-[1.5px] inset-ring-edge',
  ghost: 'text-primary',
  danger: 'bg-danger text-on-danger',
  /** Removes something, but is not the main thing on the screen. */
  'ghost-danger': 'text-danger',
}

const sizes: Record<ButtonSize, string> = {
  md: 'min-h-11 px-5 py-2 text-base',
  lg: 'min-h-14 px-7 py-3 text-lg',
}

/** The classes of a button with a text label. */
export function buttonClasses(variant: ButtonVariant, size: ButtonSize): string {
  return cx(
    'pressable inline-flex items-center justify-center gap-2 rounded-full text-center leading-tight font-bold',
    buttonColours[variant],
    sizes[size],
  )
}

/** The click handler of a button that is switched off. Also stops it from sending a form. */
export function ignorePress(event: MouseEvent) {
  event.preventDefault()
}
