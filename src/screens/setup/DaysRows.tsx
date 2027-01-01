import type { RefObject } from 'react'
import { useDoc } from '../../app/store'
import { groupLabel } from '../../core/plans'
import { recipesByProtein } from '../../core/recipes'
import type { Group, Id } from '../../core/types'
import { Card } from '../../ui/Card'
import { DaysRow } from './DaysRow'
import { isEitherOr } from './rows'
import { count } from './words'

interface DaysRowsProps {
  /** One row per protein, then the either-or groups. A row may have no days. */
  rows: Group[]
  onRows: (rows: Group[]) => void
  /** How many days still have no protein. No row can take more than these. */
  left: number
  /** How many dishes a row already holds: it cannot have fewer days. None in a new plan. */
  heldBy?: (row: Group) => number
  /** The button under the rows. It takes the focus when a row is removed. */
  addGroupButton: RefObject<HTMLButtonElement | null>
}

/** The days of a plan shared out over its proteins and either-or groups, a stepper for each. */
export function DaysRows({ rows, onRows, left, heldBy = () => 0, addGroupButton }: DaysRowsProps) {
  const doc = useDoc()
  const proteins = rows.filter((row) => !isEitherOr(row))
  const eitherOr = rows.filter(isEitherOr)
  const recipes = recipesByProtein(doc)

  function recipesNote(proteinId: Id | undefined): string {
    const mine = recipes.find(({ protein }) => protein.id === proteinId)?.recipes.length ?? 0
    return mine === 0 ? 'No recipes yet' : count(mine, 'recipe')
  }

  /** What every row shows. A row with dishes says so: that is why it cannot go lower. */
  const rowProps = (row: Group) => {
    const held = heldBy(row)
    return {
      label: groupLabel(doc, row),
      note:
        held > 0
          ? `${count(held, 'dish', 'dishes')} chosen, so at least ${count(held, 'day')}`
          : undefined,
      days: row.count,
      min: held,
      max: row.count + Math.max(left, 0),
      onDays: (next: number) =>
        onRows(rows.map((other) => (other === row ? { ...row, count: next } : other))),
    }
  }

  function remove(row: Group) {
    onRows(rows.filter((other) => other !== row))
    // The row takes its button with it, so the focus moves to the button under the rows.
    addGroupButton.current?.focus()
  }

  return (
    <>
      {proteins.length > 0 && (
        <Card className="py-1">
          <ul role="list" aria-label="Proteins" className="divide-y divide-line">
            {proteins.map((row) => {
              const props = rowProps(row)
              return (
                <DaysRow
                  key={row.id}
                  {...props}
                  note={props.note ?? recipesNote(row.proteinIds[0])}
                />
              )
            })}
          </ul>
        </Card>
      )}
      {eitherOr.length > 0 && (
        <Card className="py-1">
          <ul role="list" aria-label="Either-or groups" className="divide-y divide-line">
            {eitherOr.map((row) => (
              <DaysRow
                key={row.id}
                {...rowProps(row)}
                onRemove={heldBy(row) > 0 ? undefined : () => remove(row)}
              />
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
