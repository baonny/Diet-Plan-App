import { describe, expect, test } from 'vitest'
import type { GroceryLine } from '../../core/grocery'
import type { GroceryItem } from '../../core/types'
import { byShop, groceryRows, itemNameError, sectionOf } from './rows'

function line(name: string, changes: Partial<GroceryLine> = {}): GroceryLine {
  return {
    key: name.toLowerCase(),
    name,
    amounts: [],
    recipeNames: ['Beef stew'],
    ticked: false,
    atHome: false,
    neededFor: [],
    ...changes,
  }
}

function item(name: string, ticked = false): GroceryItem {
  return {
    id: `plan|${name.toLowerCase()}`,
    updatedAt: 1,
    deleted: false,
    planId: 'plan',
    name,
    ticked,
  }
}

describe('groceryRows', () => {
  test('the ingredients and the own items are one list, A to Z', () => {
    const rows = groceryRows([line('Carrots'), line('onion')], [item('Milk'), item('bread')])
    expect(rows.map((row) => row.name)).toEqual(['bread', 'Carrots', 'Milk', 'onion'])
  })

  test('an ingredient and an own item never share an id', () => {
    const [first, second] = groceryRows([line('plan|milk')], [item('Milk')])
    expect(first?.id).not.toBe(second?.id)
  })
})

describe('sectionOf', () => {
  const section = (lines: GroceryLine[], items: GroceryItem[] = []) =>
    groceryRows(lines, items).map(sectionOf)

  test('an ingredient is to buy until it is ticked', () => {
    expect(section([line('Onion')])).toEqual(['toBuy'])
    expect(section([line('Onion', { ticked: true })])).toEqual(['inBasket'])
  })

  test('an ingredient that is at home has its own part', () => {
    expect(section([line('Onion', { ticked: true, atHome: true })])).toEqual(['atHome'])
  })

  test('an own item is to buy or in the basket', () => {
    expect(section([], [item('Milk')])).toEqual(['toBuy'])
    expect(section([], [item('Milk', true)])).toEqual(['inBasket'])
  })
})

describe('byShop', () => {
  const rows = groceryRows([line('Short rib'), line('Bok choy'), line('Salt')], [item('Eggs')])
  const shops: Record<string, string> = {
    'Short rib': 'Costco',
    Eggs: 'Costco',
    'Bok choy': 'Asian market',
  }
  const shopOf = (name: string) => shops[name] ?? null

  test('the shops come A to Z, then what is bought anywhere, each part A to Z', () => {
    expect(
      byShop(rows, shopOf).map((group) => [group.shop, group.rows.map((row) => row.name)]),
    ).toEqual([
      ['Asian market', ['Bok choy']],
      ['Costco', ['Eggs', 'Short rib']],
      [null, ['Salt']],
    ])
  })

  test('with no shop set, everything is one part', () => {
    expect(byShop(rows, () => null)).toEqual([{ shop: null, rows }])
    expect(byShop([], shopOf)).toEqual([])
  })
})

describe('itemNameError', () => {
  const rows = groceryRows([line('Onion')], [item('Milk')])

  test('a new name can be added', () => {
    expect(itemNameError(rows, 'Bread')).toBeUndefined()
  })

  test('nothing typed', () => {
    expect(itemNameError(rows, '   ')).toBe('Type what to add.')
  })

  test('an ingredient that is on the list, however it is typed', () => {
    expect(itemNameError(rows, ' ONION ')).toBe('Onion is on your list already.')
  })

  test('an own item that is on the list', () => {
    expect(itemNameError(rows, 'milk')).toBe('Milk is on your list already.')
  })
})
