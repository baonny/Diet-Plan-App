import { LoaderCircle, type LucideIcon } from 'lucide-react'
import { useId, type ComponentProps } from 'react'
import { buttonClasses, ignorePress, type ButtonSize, type ButtonVariant } from './buttonBase'
import { cx } from './cx'

export interface ButtonProps extends Omit<ComponentProps<'button'>, 'disabled'> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Shown before the label. */
  icon?: LucideIcon
  /** Swaps the label for a spinner and ignores presses. The button keeps its size. */
  loading?: boolean
  disabled?: boolean
  /** Why the button is disabled. Shown under it while it is. */
  disabledReason?: string
  /** Placement in the layout around the button (width, margin, flex). */
  className?: string
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  loading = false,
  disabled = false,
  disabledReason,
  className,
  onClick,
  children,
  ...rest
}: ButtonProps) {
  const reasonId = useId()
  const reason = disabled ? disabledReason : undefined
  const inactive = disabled || loading

  return (
    <span className={cx('inline-flex flex-col gap-1.5', className)}>
      <button
        type="button"
        aria-describedby={reason === undefined ? undefined : reasonId}
        {...rest}
        // aria-disabled, not disabled: the button stays reachable by keyboard, so the reason
        // under it can be read out, and it keeps the focus when it starts loading.
        aria-disabled={inactive}
        aria-busy={loading}
        onClick={inactive ? ignorePress : onClick}
        className={buttonClasses(variant, size)}
      >
        <span className={cx('inline-flex items-center gap-2', loading && 'opacity-0')}>
          {Icon && <Icon aria-hidden className="size-5 shrink-0" />}
          {children}
        </span>
        {loading && (
          <LoaderCircle
            aria-hidden
            className="absolute inset-0 m-auto size-5 motion-safe:animate-spin"
          />
        )}
      </button>
      {reason !== undefined && (
        // Zero width of its own, so a long reason wraps under the button instead of widening it.
        <span id={reasonId} className="w-0 min-w-full text-center text-sm text-ink-muted">
          {reason}
        </span>
      )}
    </span>
  )
}
