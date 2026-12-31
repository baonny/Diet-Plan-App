import { describe, expect, test } from 'vitest'
import { backFrom, recipeEditPath, recipePath } from './cameFrom'

describe('backFrom', () => {
  test('leads to the recipe list when no screen is named', () => {
    expect(backFrom(null)).toEqual({ to: '/recipes', label: 'Recipes' })
  })

  test('leads to the screen the recipe was opened from, by its name', () => {
    expect(backFrom('/')).toEqual({ to: '/', label: 'Plan' })
    expect(backFrom('/plans')).toEqual({ to: '/plans', label: 'Plans' })
    expect(backFrom('/plans/p1')).toEqual({ to: '/plans/p1', label: 'Plan' })
    expect(backFrom('/plans/p1/pick')).toEqual({ to: '/plans/p1/pick', label: 'Choose your food' })
    expect(backFrom('/groceries')).toEqual({ to: '/groceries', label: 'Groceries' })
    expect(backFrom('/plans/p1/groceries').label).toBe('Groceries')
    expect(backFrom('/diary')).toEqual({ to: '/diary', label: 'Diary' })
  })

  test('keeps what the screen was showing, such as a search', () => {
    expect(backFrom('/recipes?search=rice&order=most')).toEqual({
      to: '/recipes?search=rice&order=most',
      label: 'Recipes',
    })
  })

  test('leads to the recipe list for anything that is not a screen of the app', () => {
    expect(backFrom('').to).toBe('/recipes')
    expect(backFrom('/nowhere').to).toBe('/recipes')
    expect(backFrom('https://example.com/').to).toBe('/recipes')
    expect(backFrom('//example.com').to).toBe('/recipes')
    expect(backFrom('/recipes/stew').to).toBe('/recipes')
  })
})

describe('recipePath', () => {
  test('carries the screen the recipe is opened from', () => {
    expect(recipePath('stew', '/plans/p1')).toBe('/recipes/stew?from=%2Fplans%2Fp1')
    expect(recipeEditPath('stew', '/')).toBe('/recipes/stew/edit?from=%2F')
  })

  test('comes back out of the address as it went in', () => {
    const address = recipePath('stew', '/recipes?search=red rice&order=most')
    const from = new URL(address, 'https://app.example').searchParams.get('from')
    expect(from).toBe('/recipes?search=red rice&order=most')
  })

  test('is the plain address when Back leads to the recipe list anyway', () => {
    expect(recipePath('stew', null)).toBe('/recipes/stew')
    expect(recipePath('stew', '/recipes')).toBe('/recipes/stew')
    expect(recipeEditPath('stew', null)).toBe('/recipes/stew/edit')
  })
})
