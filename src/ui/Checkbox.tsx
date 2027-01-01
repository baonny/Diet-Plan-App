import type { ComponentProps, ReactNode } from 'react'
import { cx } from './cx'
import { Hint, type HintTarget } from './Hint'

export type CheckboxProps = Omit<ComponentProps<'input'>, 'type' | 'className' | 'children'> & {
  /** Strikes the label through while the box is ticked. */
  strike?: boolean
  className?: string
} & (
    | { /** The visible label. */ children: ReactNode }
    | { children?: undefined; /** Names a box that has no visible label. */ 'aria-label': string }
  )

/**
 * A tick box. The tick draws itself when the box is ticked. A box with no visible label shows
 * its name as a hint, like a button that is only an icon.
 */
export function Checkbox({ strike = false, className, children, ...rest }: CheckboxProps) {
  const name = rest['aria-label']

  const box = (hint?: HintTarget) => (
    <label
      {...hint}
      className={cx(
        'group/tick inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-3 has-disabled:cursor-not-allowed has-disabled:opacity-45',
        children === undefined && 'justify-center',
        className,
      )}
    >
      <input type="checkbox" {...rest} className="sr-only" />
      <span
        aria-hidden
        className="flex size-6 shrink-0 items-center justify-center rounded-lg border-2 border-edge bg-surface text-on-accent transition-pop group-active/tick:duration-75 group-active/tick:ease-out group-has-checked/tick:border-accent group-has-checked/tick:bg-accent group-has-focus-visible/tick:outline-2 group-has-focus-visible/tick:outline-offset-2 group-has-focus-visible/tick:outline-focus group-has-enabled/tick:group-hover/tick:ring-4 group-has-enabled/tick:group-hover/tick:ring-primary/15 motion-safe:group-active/tick:scale-90"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-4 scale-50 transition-pop group-has-checked/tick:scale-100"
        >
          <path
            d="M5 12.5 10 17.5 19 7.5"
            pathLength={1}
            strokeDasharray={1}
            className="opacity-0 [stroke-dashoffset:1] group-has-checked/tick:opacity-100 group-has-checked/tick:[stroke-dashoffset:0] motion-safe:group-has-checked/tick:transition-[stroke-dashoffset] motion-safe:group-has-checked/tick:duration-300 motion-safe:group-has-checked/tick:ease-out"
          />
        </svg>
      </span>
      {children !== undefined && (
        <span
          className={cx(
            'min-w-0',
            strike && 'group-has-checked/tick:text-ink-muted group-has-checked/tick:line-through',
          )}
        >
          {children}
        </span>
      )}
    </label>
  )

  return children === undefined && name !== undefined ? <Hint text={name}>{box}</Hint> : box()
}
