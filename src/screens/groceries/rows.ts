import { groceryKey, type GroceryLine } from '../../core/grocery'
import type { GroceryItem } from '../../core/types'

/** One row of the list on screen: an ingredient the dishes need, or an item the person added. */
export type GroceryRow = { id: string; name: string } & (
  { kind: 'line'; line: GroceryLine } | { kind: 'item'; item: GroceryItem }
)

export type SectionName = 'toBuy' | 'atHome' | 'inBasket'

/** The ingredients and the person's own items as one list, A to Z. */
export function groceryRows(lines: GroceryLine[], items: GroceryItem[]): GroceryRow[] {
  const rows: GroceryRow[] = [
    ...lines.map((line) => ({
      kind: 'line' as const,
      id: `line:${line.key}`,
      name: line.name,
      line,
    })),
    ...items.map((item) => ({
      kind: 'item' as const,
      id: `item:${item.id}`,
      name: item.name,
      item,
    })),
  ]
  return rows.toSorted((a, b) => groceryKey(a.name).localeCompare(groceryKey(b.name)))
}

/** The part of the list a row is shown in. */
export function sectionOf(row: GroceryRow): SectionName {
  if (row.kind === 'item') return row.item.ticked ? 'inBasket' : 'toBuy'
  if (row.line.atHome) return 'atHome'
  return row.line.ticked ? 'inBasket' : 'toBuy'
}

/** Rows that are bought at the same shop. `shop` is null for those bought anywhere. */
export interface ShopGroup {
  shop: string | null
  rows: GroceryRow[]
}

/** The rows split by the shop each is usually bought at: the shops A to Z, then the rest. */
export function byShop(rows: GroceryRow[], shopOf: (name: string) => string | null): ShopGroup[] {
  const groups = new Map<string | null, GroceryRow[]>()
  for (const row of rows) {
    const shop = shopOf(row.name)
    groups.set(shop, [...(groups.get(shop) ?? []), row])
  }
  return [...groups]
    .map(([shop, group]) => ({ shop, rows: group }))
    .toSorted(
      (a, b) =>
        Number(a.shop === null) - Number(b.shop === null) ||
        groceryKey(a.shop ?? '').localeCompare(groceryKey(b.shop ?? '')),
    )
}

/** Why a typed name cannot be added to the list, or undefined when it can. */
export function itemNameError(rows: GroceryRow[], name: string): string | undefined {
  const key = groceryKey(name)
  if (key === '') return 'Type what to add.'
  const same = rows.find((row) => groceryKey(row.name) === key)
  return same === undefined ? undefined : `${same.name} is on your list already.`
}
