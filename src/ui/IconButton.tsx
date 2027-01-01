import type { LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { buttonColours, ignorePress, type ButtonVariant } from './buttonBase'
import { cx } from './cx'
import { Hint, type HintTarget } from './Hint'

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children' | 'disabled'> {
  icon: LucideIcon
  /**
   * Says what the button does, for people who cannot see the icon. Everyone else gets the same
   * words as a hint: when the pointer rests on the button, and when a finger holds it.
   */
  'aria-label': string
  /**
   * One or two words shown under the icon, for an icon that not everyone knows, such as
   * "At home" under a house. They must also be in the aria-label.
   */
  label?: string
  variant?: ButtonVariant
  disabled?: boolean
}

/**
 * A 44px button that shows an icon: round with the icon alone, and a little wider with a short
 * word under it. Only an icon that everyone knows (close, add, remove, edit) goes without the word.
 */
export function IconButton({
  icon: Icon,
  label,
  variant = 'ghost',
  disabled = false,
  className,
  onClick,
  ...rest
}: IconButtonProps) {
  const button = (hint?: HintTarget) => (
    <button
      type="button"
      {...rest}
      {...hint}
      // aria-disabled, not disabled: the button keeps the focus when it switches off under it.
      aria-disabled={disabled}
      onClick={disabled ? ignorePress : onClick}
      className={cx(
        'pressable inline-flex shrink-0 items-center justify-center',
        label === undefined
          ? 'size-11 rounded-full'
          : 'min-h-11 min-w-11 flex-col gap-0.5 rounded-control px-1.5 text-xs leading-none font-bold whitespace-nowrap',
        buttonColours[variant],
        className,
      )}
    >
      <Icon aria-hidden className="size-5" />
      {label}
    </button>
  )

  // The word under the icon already says what a hint would.
  return label === undefined ? <Hint text={rest['aria-label']}>{button}</Hint> : button()
}
