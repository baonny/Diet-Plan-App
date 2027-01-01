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
 * The rows for changing a plan that is already made: its own groups, with a row without days
 * for every protein in use that has no group of its own, so that days can be moved to it.
 */
export function planRows(doc: Doc, groups: Group[], newId: () => Id): Group[] {
  const proteins = groups.filter((group) => !isEitherOr(group))
  return [
    ...proteins,
    ...activeProteins(doc)
      .filter(({ id }) => !proteins.some((group) => group.proteinIds[0] === id))
      .map(({ id }) => ({ id: newId(), proteinIds: [id], count: 0 })),
    ...groups.filter(isEitherOr),
  ]
}

/** True when the rows that have days are the groups the plan has now, with the same days. */
export function sameDays(rows: Group[], groups: Group[]): boolean {
  const kept = rows.filter((row) => row.count > 0)
  return (
    kept.length === groups.length &&
    kept.every((row) => groups.some((group) => group.id === row.id && group.count === row.count))
  )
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

/**
 * The rows after the proteins in use changed while the step is open: a protein that was just
 * added gets a row with no days, after the other single proteins. The same rows are given
 * back when nothing is missing.
 */
export function withNewProteins(doc: Doc, rows: Group[], newId: () => Id): Group[] {
  const missing = activeProteins(doc).filter(
    ({ id }) => !rows.some((row) => sameProteins(row.proteinIds, [id])),
  )
  if (missing.length === 0) return rows
  return [
    ...rows.filter((row) => !isEitherOr(row)),
    ...missing.map(({ id }) => ({ id: newId(), proteinIds: [id], count: 0 })),
    ...rows.filter(isEitherOr),
  ]
}
