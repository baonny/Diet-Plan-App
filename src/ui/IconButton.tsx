import type { LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { buttonColours, ignorePress, type ButtonVariant } from './buttonBase'
import { cx } from './cx'

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children' | 'disabled'> {
  icon: LucideIcon
  /** Says what the button does, for people who cannot see the icon. */
  'aria-label': string
  variant?: ButtonVariant
  disabled?: boolean
}

/** A round 44px button that shows only an icon. */
export function IconButton({
  icon: Icon,
  variant = 'ghost',
  disabled = false,
  className,
  onClick,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      // aria-disabled, not disabled: the button keeps the focus when it switches off under it.
      aria-disabled={disabled}
      onClick={disabled ? ignorePress : onClick}
      className={cx(
        'pressable inline-flex size-11 shrink-0 items-center justify-center rounded-full',
        buttonColours[variant],
        className,
      )}
    >
      <Icon aria-hidden className="size-5" />
    </button>
  )
}
