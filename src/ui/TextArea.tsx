import type { ComponentProps } from 'react'
import { cx } from './cx'
import { Field, fieldInput, type FieldProps } from './Field'

export interface TextAreaProps
  extends Omit<ComponentProps<'textarea'>, 'className'>, Omit<FieldProps, 'children'> {}

/** A text input of several lines with its label, hint and error. */
export function TextArea({ label, hint, error, className, rows = 4, ...rest }: TextAreaProps) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(control) => (
        <textarea
          {...rest}
          {...control}
          rows={rows}
          className={cx(fieldInput, 'block resize-y py-3')}
        />
      )}
    </Field>
  )
}
