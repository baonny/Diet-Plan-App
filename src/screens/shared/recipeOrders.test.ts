import { describe, expect, test } from 'vitest'
import { recipeOrderOf } from './recipeOrders'

describe('recipeOrderOf', () => {
  test('reads an order that was written down', () => {
    expect(recipeOrderOf('name')).toBe('name')
    expect(recipeOrderOf('longest')).toBe('longest')
    expect(recipeOrderOf('most')).toBe('most')
  })

  test('is A to Z for nothing and for anything else', () => {
    expect(recipeOrderOf(null)).toBe('name')
    expect(recipeOrderOf('')).toBe('name')
    expect(recipeOrderOf('newest')).toBe('name')
  })
})
