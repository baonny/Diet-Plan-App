import { DAY_MS, addDays, dayStart, planEnd } from './dates'
import { isGone } from './doc'
import { TABLES, type Doc, type Id } from './types'

interface Stamped {
  updatedAt: number
  gone?: true
}

/** How long a grocery tick is kept after its plan's last day: about two months. */
const TICKS_KEPT_MS = 61 * DAY_MS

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

/**
 * The copy that wins: one that is gone for good, else the newer one. Equal stamps are settled
 * the same way on every device.
 */
function newer<T extends Stamped>(a: T, b: T): T {
  if (isGone(a) !== isGone(b)) return isGone(a) ? a : b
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
 * Drops the grocery ticks nobody looks at any more: those of a plan that ended more than two
 * months ago, once the tick itself is that old too. "Ago" is counted from the newest change in
 * the data, not from the clock, so every device drops exactly the same rows.
 */
function withoutOldTicks(doc: Doc): Doc {
  const oldBefore = latestStamp(doc) - TICKS_KEPT_MS
  const kept = Object.entries(doc.groceryTicks).filter(([, tick]) => {
    const plan = doc.plans[tick.planId]
    if (plan === undefined || tick.updatedAt >= oldBefore) return true
    return dayStart(addDays(planEnd(plan.kind, plan.startDate), 1)) >= oldBefore
  })
  return { ...doc, groceryTicks: Object.fromEntries(kept) }
}

/**
 * Combines two copies of the data row by row, keeping the newer copy of each row, and drops
 * old grocery ticks. The order of the arguments does not matter and merging twice changes
 * nothing, so any two devices that have seen the same rows end up identical.
 */
export function mergeDocs(a: Doc, b: Doc): Doc {
  return withoutOldTicks({
    app: a.app,
    schemaVersion: a.schemaVersion,
    proteins: mergeTable(a.proteins, b.proteins),
    recipes: mergeTable(a.recipes, b.recipes),
    plans: mergeTable(a.plans, b.plans),
    dishes: mergeTable(a.dishes, b.dishes),
    groceryTicks: mergeTable(a.groceryTicks, b.groceryTicks),
    groceryItems: mergeTable(a.groceryItems, b.groceryItems),
    groceryHabits: mergeTable(a.groceryHabits, b.groceryHabits),
    days: mergeTable(a.days, b.days),
  })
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
