import { describe, expect, test } from 'vitest'
import { parseRepository } from './repository'

describe('parseRepository', () => {
  const expected = { owner: 'ben', repo: 'dinner-plan-data' }

  test.each([
    'ben/dinner-plan-data',
    '  ben/dinner-plan-data  ',
    'ben/dinner-plan-data/',
    'ben/dinner-plan-data.git',
    'https://github.com/ben/dinner-plan-data',
    'https://github.com/ben/dinner-plan-data/',
    'https://github.com/ben/dinner-plan-data.git',
    'http://www.github.com/ben/dinner-plan-data',
    'github.com/ben/dinner-plan-data',
    'HTTPS://GitHub.com/ben/dinner-plan-data',
  ])('reads %j', (text) => {
    expect(parseRepository(text)).toEqual(expected)
  })

  test('keeps the names as they were typed', () => {
    expect(parseRepository('Ben_Hui/My.Recipes')).toEqual({ owner: 'Ben_Hui', repo: 'My.Recipes' })
  })

  test.each([
    '',
    'ben',
    'ben/',
    '/dinner-plan-data',
    'ben dinner-plan-data',
    'ben/dinner plan data',
    'ben/dinner-plan-data/settings',
    'github.com/ben',
    'https://gitlab.com/ben/dinner-plan-data',
    'https://github.com/ben/dinner-plan-data?tab=readme',
    'github_pat_11ABCDEFG',
  ])('refuses %j', (text) => {
    expect(parseRepository(text)).toBeNull()
  })
})
