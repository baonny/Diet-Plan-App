import type { MouseEvent } from 'react'
import { cx } from './cx'

/* What Button, ButtonLink and IconButton share. */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ghost-danger'

/** The resting colours of each kind of button. Hover, press and disabled come from `pressable`. */
export const buttonColours: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary',
  secondary: 'bg-surface text-primary inset-ring-[1.5px] inset-ring-edge',
  ghost: 'text-primary',
  danger: 'bg-danger text-on-danger',
  /** Removes something, but is not the main thing on the screen. */
  'ghost-danger': 'text-danger',
}

/** The classes of a button with a text label. */
export function buttonClasses(variant: ButtonVariant): string {
  return cx(
    'pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2 text-center text-base leading-tight font-bold',
    buttonColours[variant],
  )
}

/** The click handler of a button that is switched off. Also stops it from sending a form. */
export function ignorePress(event: MouseEvent) {
  event.preventDefault()
}
