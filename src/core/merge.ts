import { TABLES, type Doc, type Id } from './types'

interface Stamped {
  updatedAt: number
}

/**
 * A row as text that depends only on what the row holds, not on the order its fields were
 * written in. Two rows are the same row exactly when this text is the same.
 */
function canonical(row: unknown): string {
  return JSON.stringify(row, (_key, value: unknown) =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  )
}

/** The copy that wins: the newer one. Equal stamps are settled the same way on every device. */
function newer<T extends Stamped>(a: T, b: T): T {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b
  return canonical(a) >= canonical(b) ? a : b
}

function mergeTable<T extends Stamped>(a: Record<Id, T>, b: Record<Id, T>): Record<Id, T> {
  const merged = { ...a }
  for (const [id, row] of Object.entries(b)) {
    const mine = merged[id]
    merged[id] = mine === undefined ? row : newer(mine, row)
  }
  return merged
}

/**
 * Combines two copies of the data row by row, keeping the newer copy of each row.
 * The order of the arguments does not matter and merging twice changes nothing,
 * so any two devices that have seen the same rows end up identical.
 */
export function mergeDocs(a: Doc, b: Doc): Doc {
  return {
    app: a.app,
    schemaVersion: a.schemaVersion,
    proteins: mergeTable(a.proteins, b.proteins),
    recipes: mergeTable(a.recipes, b.recipes),
    plans: mergeTable(a.plans, b.plans),
    dishes: mergeTable(a.dishes, b.dishes),
    groceryTicks: mergeTable(a.groceryTicks, b.groceryTicks),
  }
}

/** True when both copies hold exactly the same rows. */
export function sameRows(a: Doc, b: Doc): boolean {
  return TABLES.every((table) => {
    const rowsA: Record<Id, Stamped> = a[table]
    const rowsB: Record<Id, Stamped> = b[table]
    const ids = Object.keys(rowsA)
    return (
      ids.length === Object.keys(rowsB).length &&
      ids.every((id) => {
        const rowA = rowsA[id]
        const rowB = rowsB[id]
        return rowB !== undefined && (rowA === rowB || canonical(rowA) === canonical(rowB))
      })
    )
  })
}

/** The newest stamp anywhere in the data. */
export function latestStamp(doc: Doc): number {
  let latest = 0
  for (const table of TABLES) {
    for (const row of Object.values(doc[table])) latest = Math.max(latest, row.updatedAt)
  }
  return latest
}

/**
 * The stamp for the next change: the clock's time, but always later than anything already
 * seen, so a change made after a sync beats what was synced even if this device's clock is slow.
 */
export function nextStamp(latestSeen: number, now: number): number {
  return Math.max(now, latestSeen + 1)
}
