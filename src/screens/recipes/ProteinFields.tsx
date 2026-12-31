import { useId, type Ref } from 'react'
import type { Id, Protein } from '../../core/types'
import { ButtonLink } from '../../ui/ButtonLink'
import { ChoiceChip } from '../../ui/ChoiceChip'
import { Field } from '../../ui/Field'

/** A protein's name on its chip. One that was removed is marked as such. */
function chipLabel(protein: Protein): string {
  return protein.deleted ? `${protein.name} (removed)` : protein.name
}

interface MainProteinFieldProps {
  /** The proteins to choose from. One that was removed is marked as such. */
  choices: Protein[]
  value: Id
  error?: string
  onChange: (proteinId: Id) => void
  /** Reaches the group of chips, so the form can move the focus here when none is chosen. */
  ref: Ref<HTMLDivElement>
}

/** The one protein the recipe counts for when dishes are picked. */
export function MainProteinField({ choices, value, error, onChange, ref }: MainProteinFieldProps) {
  const name = useId()

  return (
    <Field
      label="Main protein"
      hint="This decides which protein group the dish counts for."
      error={error}
    >
      {(control) => (
        <div
          {...control}
          ref={ref}
          role="radiogroup"
          aria-label="Main protein"
          className="flex flex-wrap items-center gap-2"
        >
          {choices.map((protein) => (
            <ChoiceChip
              key={protein.id}
              type="radio"
              name={name}
              checked={protein.id === value}
              onChange={() => onChange(protein.id)}
            >
              {chipLabel(protein)}
            </ChoiceChip>
          ))}
          {choices.length === 0 && (
            <>
              <p className="text-ink-muted">You have no proteins to choose from.</p>
              <ButtonLink variant="ghost" to="/settings/proteins">
                Add a protein
              </ButtonLink>
            </>
          )}
        </div>
      )}
    </Field>
  )
}

interface AlsoContainsFieldProps {
  /** The proteins to choose from. One that was removed is marked as such. */
  choices: Protein[]
  value: Id[]
  onChange: (proteinIds: Id[]) => void
}

/** The other proteins in the dish. They are labels only. */
export function AlsoContainsField({ choices, value, onChange }: AlsoContainsFieldProps) {
  if (choices.length === 0) return null

  return (
    <Field label="Also contains (optional)">
      {(control) => (
        <div {...control} role="group" aria-label="Also contains" className="flex flex-wrap gap-2">
          {choices.map((protein) => (
            <ChoiceChip
              key={protein.id}
              type="checkbox"
              checked={value.includes(protein.id)}
              onChange={(checked) =>
                onChange(
                  checked ? [...value, protein.id] : value.filter((other) => other !== protein.id),
                )
              }
            >
              {chipLabel(protein)}
            </ChoiceChip>
          ))}
        </div>
      )}
    </Field>
  )
}
