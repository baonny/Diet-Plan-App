import { useState, type Ref } from 'react'
import { Button } from '../../ui/Button'
import { cx } from '../../ui/cx'
import { Field, fieldInput } from '../../ui/Field'

interface KeyFieldProps {
  value: string
  onChange: (value: string) => void
  error: string | undefined
  /** Lets the form put the cursor in the field. */
  box: Ref<HTMLInputElement>
}

/** The field for the access key. The key stays hidden like a password until Show is pressed. */
export function KeyField({ value, onChange, error, box }: KeyFieldProps) {
  const [shown, setShown] = useState(false)

  return (
    <Field label="Access key" hint="It starts with github_pat_" error={error}>
      {(control) => (
        <div className="flex items-center gap-2">
          <input
            {...control}
            ref={box}
            type={shown ? 'text' : 'password'}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className={cx(fieldInput, 'min-h-12 min-w-0 flex-1')}
          />
          <Button
            variant="ghost"
            aria-label={shown ? 'Hide the access key' : 'Show the access key'}
            onClick={() => setShown(!shown)}
            className="w-20 shrink-0"
          >
            {shown ? 'Hide' : 'Show'}
          </Button>
        </div>
      )}
    </Field>
  )
}
