import { describe, expect, test } from 'vitest'
import type { GroceryLine } from '../../core/grocery'
import { lineNote, moreNeededNote } from './lineNote'

function line(amounts: string[], recipeNames: string[], neededFor: string[] = []): GroceryLine {
  return {
    key: 'onion',
    name: 'Onion',
    amounts,
    recipeNames,
    ticked: false,
    atHome: false,
    neededFor,
  }
}

describe('lineNote', () => {
  test('one dish: its amount, then its name', () => {
    expect(lineNote(line(['2'], ['Beef stew']))).toBe('2 · for Beef stew')
  })

  test('several dishes: the amounts side by side, then how many dishes', () => {
    expect(lineNote(line(['5 cloves', '1 bulb'], ['Beef stew', 'Curry', 'Tacos']))).toBe(
      '5 cloves + 1 bulb · for 3 dishes',
    )
  })

  test('no amounts: only what it is for', () => {
    expect(lineNote(line([], ['Beef stew']))).toBe('for Beef stew')
    expect(lineNote(line([], ['Beef stew', 'Curry']))).toBe('for 2 dishes')
  })
})

describe('moreNeededNote', () => {
  const back = (neededFor: string[]) => moreNeededNote(line([], ['Beef stew'], neededFor))

  test('a line that never came back has no note', () => {
    expect(back([])).toBeUndefined()
  })

  test('one or two dishes are named', () => {
    expect(back(['Curry'])).toBe('More needed for Curry')
    expect(back(['Curry', 'Tacos'])).toBe('More needed for Curry and Tacos')
  })

  test('more dishes are counted', () => {
    expect(back(['Curry', 'Tacos', 'Stew'])).toBe('More needed for 3 dishes')
  })
})
