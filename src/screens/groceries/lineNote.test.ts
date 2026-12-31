import { describe, expect, test } from 'vitest'
import type { GroceryLine } from '../../core/grocery'
import { lineNote } from './lineNote'

function line(amounts: string[], recipeNames: string[]): GroceryLine {
  return { key: 'onion', name: 'Onion', amounts, recipeNames, ticked: false }
}

describe('lineNote', () => {
  test('one dish: its amount, then its name', () => {
    expect(lineNote(line(['2'], ['Beef stew']))).toBe('2 · for Beef stew')
  })

  test('several dishes: the amounts side by side, then how many dishes', () => {
    expect(lineNote(line(['2', '1 large'], ['Beef stew', 'Curry', 'Tacos']))).toBe(
      '2 + 1 large · for 3 dishes',
    )
  })

  test('one dish planned twice gives its amount twice', () => {
    expect(lineNote(line(['2', '2'], ['Beef stew']))).toBe('2 + 2 · for Beef stew')
  })

  test('no amounts: only what it is for', () => {
    expect(lineNote(line([], ['Beef stew']))).toBe('for Beef stew')
    expect(lineNote(line([], ['Beef stew', 'Curry']))).toBe('for 2 dishes')
  })
})
