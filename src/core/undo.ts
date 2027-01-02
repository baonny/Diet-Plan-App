import { isGone } from './doc'
import { TABLES, type Command, type Doc, type Id } from './types'

interface Row {
  id: Id
  updatedAt: number
  deleted: boolean
  gone?: true
}

type Table<R extends Row> = Record<Id, R>

/** Builds the step that takes back, in one table, the rows a change wrote. */
function undoTable<R extends Row>(before: Table<R>, after: Table<R>) {
  const written = Object.values(after).filter((row) => before[row.id] !== row)
  return (current: Table<R>, stamp: number): Table<R> =>
    written.reduce((next, row) => {
      // Someone (this device or the other one) changed the row since: leave their change alone.
      if (next[row.id]?.updatedAt !== row.updatedAt) return next
      // Removing for good cannot be taken back: the other devices would not follow.
      if (isGone(row)) return next
      // A row that did not exist before cannot be erased (rows never are), so it is removed.
      const restored = before[row.id] ?? { ...row, deleted: true }
      return { ...next, [row.id]: { ...restored, updatedAt: stamp } }
    }, current)
}

/**
 * The change that takes back what turned `before` into `after`. It only touches rows that are
 * still exactly as that change left them, so it never overwrites something done since.
 */
export function undoOf(before: Doc, after: Doc): Command {
  const proteins = undoTable(before.proteins, after.proteins)
  const recipes = undoTable(before.recipes, after.recipes)
  const plans = undoTable(before.plans, after.plans)
  const dishes = undoTable(before.dishes, after.dishes)
  const groceryTicks = undoTable(before.groceryTicks, after.groceryTicks)
  const groceryItems = undoTable(before.groceryItems, after.groceryItems)
  const groceryHabits = undoTable(before.groceryHabits, after.groceryHabits)
  const days = undoTable(before.days, after.days)
  return (doc, { stamp }) => {
    const undone: Doc = {
      ...doc,
      proteins: proteins(doc.proteins, stamp),
      recipes: recipes(doc.recipes, stamp),
      plans: plans(doc.plans, stamp),
      dishes: dishes(doc.dishes, stamp),
      groceryTicks: groceryTicks(doc.groceryTicks, stamp),
      groceryItems: groceryItems(doc.groceryItems, stamp),
      groceryHabits: groceryHabits(doc.groceryHabits, stamp),
      days: days(doc.days, stamp),
    }
    return TABLES.every((table) => undone[table] === doc[table]) ? doc : undone
  }
}
