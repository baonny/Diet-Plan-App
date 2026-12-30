import type { ComponentProps } from 'react'
import { cx } from './cx'
import { Field, fieldInput, type FieldProps } from './Field'

export interface TextFieldProps
  extends Omit<ComponentProps<'input'>, 'className'>, Omit<FieldProps, 'children'> {}

/** A one-line text input with its label, hint and error. */
export function TextField({ label, hint, error, className, ...rest }: TextFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(control) => <input {...rest} {...control} className={cx(fieldInput, 'min-h-12')} />}
    </Field>
  )
}
