import { describe, expect, test } from 'vitest'
import { repeatsError } from './toastList'

describe('repeatsError', () => {
  const showing = [
    { message: 'Could not save', tone: 'error' as const },
    { message: 'Recipe saved', tone: 'success' as const },
  ]

  test('is true for an error that is already showing', () => {
    expect(repeatsError(showing, { message: 'Could not save', tone: 'error' })).toBe(true)
  })

  test('is false for another error, and for a message that is no error', () => {
    expect(repeatsError(showing, { message: 'Could not sync', tone: 'error' })).toBe(false)
    expect(repeatsError(showing, { message: 'Recipe saved', tone: 'success' })).toBe(false)
    expect(repeatsError(showing, { message: 'Recipe saved', tone: 'error' })).toBe(false)
    expect(repeatsError([], { message: 'Could not save', tone: 'error' })).toBe(false)
  })
})
