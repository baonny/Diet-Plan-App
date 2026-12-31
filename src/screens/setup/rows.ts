import { activeProteins } from '../../core/proteins'
import type { Doc, Group, Id } from '../../core/types'

/*
 * The rows of the proteins step. Each row is a protein group in the making: one protein, or an
 * either-or set. Unlike a saved group, a row may have no days yet.
 */

export function isEitherOr(row: Group): boolean {
  return row.proteinIds.length > 1
}

/** True when both lists name the same proteins, in any order. */
export function sameProteins(a: Id[], b: Id[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id))
}

/**
 * The rows the step starts with: one for every protein in use, then the suggested either-or
 * groups. A protein gets the days suggested for it, or none.
 */
export function startingRows(doc: Doc, suggested: Group[], newId: () => Id): Group[] {
  // Suggested groups can end up with the same proteins once removed ones are left out
  // ("Chicken" and what was "Chicken or Lamb"). They share one row, so their days are added up.
  const daysFor = (proteinIds: Id[]) =>
    suggested
      .filter((group) => sameProteins(group.proteinIds, proteinIds))
      .reduce((sum, group) => sum + group.count, 0)
  const eitherOr = suggested.filter(isEitherOr)

  return [
    ...activeProteins(doc).map(({ id }) => ({
      id: newId(),
      proteinIds: [id],
      count: daysFor([id]),
    })),
    ...eitherOr
      .filter(
        (group, index) =>
          eitherOr.findIndex((other) => sameProteins(other.proteinIds, group.proteinIds)) === index,
      )
      .map((group) => ({ ...group, count: daysFor(group.proteinIds) })),
  ]
}

/**
 * The rows a new plan is saved with: those that have days, and those without days that the
 * suggestion had too. A carried-over dish took such a row's last day and goes back into it.
 * A protein the plan before never used gets no group just because it has a row here.
 */
export function rowsToSave(rows: Group[], suggested: Group[]): Group[] {
  return rows.filter(
    (row) =>
      row.count > 0 || suggested.some((group) => sameProteins(group.proteinIds, row.proteinIds)),
  )
}
