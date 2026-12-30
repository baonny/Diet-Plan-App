import { CircleExclamationPoint } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { cx } from './cx'

/** What the input inside a Field must be given so the label, hint and error belong to it. */
export interface FieldControl {
  id: string
  'aria-describedby': string | undefined
  'aria-invalid': boolean
}

export interface FieldProps {
  label: string
  /** Help shown under the input. */
  hint?: string
  /** What is wrong with the value. Shown under the input with an icon. */
  error?: string
  className?: string
  children: (control: FieldControl) => ReactNode
}

/** The look of a text input, shared by TextField and TextArea. */
export const fieldInput =
  'w-full rounded-control border-[1.5px] border-edge bg-surface px-3.5 text-base text-ink placeholder:text-ink-muted disabled:cursor-not-allowed disabled:opacity-45 aria-invalid:border-danger'

/** A visible label above an input, with its hint and error under it. */
export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const described = [error !== undefined && errorId, hint !== undefined && hintId].filter(Boolean)

  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      {children({
        id,
        'aria-describedby': described.length > 0 ? described.join(' ') : undefined,
        'aria-invalid': error !== undefined,
      })}
      {error !== undefined && (
        <p id={errorId} className="flex items-start gap-1.5 text-sm font-bold text-danger">
          <CircleExclamationPoint aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
      {hint !== undefined && (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
    </div>
  )
}
