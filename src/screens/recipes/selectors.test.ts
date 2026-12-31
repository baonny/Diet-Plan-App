import { describe, expect, test } from 'vitest'
import { emptyDoc } from '../../core/doc'
import { activeProteins, addProtein, removeProtein } from '../../core/proteins'
import { removeRecipe, saveRecipe } from '../../core/recipes'
import type { Command, Doc } from '../../core/types'
import {
  bringsProteinBack,
  findRecipe,
  linkHost,
  proteinChoices,
  proteinNameError,
  recipesWithoutProtein,
  removedProteins,
  removedRecipes,
} from './selectors'

function apply(doc: Doc, ...commands: Command[]): Doc {
  return commands.reduce(
    (next, command, index) =>
      command(next, { stamp: index + 1, today: '2026-12-30', newId: () => 'unused' }),
    doc,
  )
}

function recipe(id: string, name: string, mainProteinId: string): Command {
  return saveRecipe(id, {
    name,
    mainProteinId,
    otherProteinIds: [],
    ingredients: [],
    steps: [],
    link: null,
    photoId: null,
  })
}

const start = emptyDoc()

describe('findRecipe', () => {
  const doc = apply(start, recipe('stew', 'Beef stew', 'beef'))

  test('finds a recipe by its id, also after it was removed', () => {
    expect(findRecipe(doc, 'stew')?.name).toBe('Beef stew')
    expect(findRecipe(apply(doc, removeRecipe('stew')), 'stew')?.deleted).toBe(true)
  })

  test('finds nothing for an id that is not a recipe', () => {
    expect(findRecipe(doc, undefined)).toBeUndefined()
    expect(findRecipe(doc, 'nope')).toBeUndefined()
    // Words every object knows must not be mistaken for a recipe.
    expect(findRecipe(doc, 'constructor')).toBeUndefined()
    expect(findRecipe(doc, 'toString')).toBeUndefined()
  })
})

describe('removedRecipes', () => {
  test('lists the removed recipes from A to Z', () => {
    const doc = apply(
      start,
      recipe('stew', 'Beef stew', 'beef'),
      recipe('curry', 'Chicken curry', 'chicken'),
      recipe('tacos', 'Fish tacos', 'fish'),
      removeRecipe('tacos'),
      removeRecipe('stew'),
    )
    expect(removedRecipes(doc).map(({ name }) => name)).toEqual(['Beef stew', 'Fish tacos'])
  })
})

describe('recipesWithoutProtein', () => {
  test('lists the recipes whose main protein is missing from the data', () => {
    const doc = apply(
      start,
      recipe('stew', 'Beef stew', 'beef'),
      recipe('odd', 'Mystery dish', 'gone'),
      recipe('old', 'Old dish', 'gone'),
      removeRecipe('old'),
      removeProtein('beef'),
    )
    expect(recipesWithoutProtein(doc).map(({ name }) => name)).toEqual(['Mystery dish'])
  })
})

describe('removedProteins', () => {
  test('lists the removed proteins from A to Z', () => {
    const doc = apply(start, removeProtein('tofu'), removeProtein('beef'))
    expect(removedProteins(doc).map(({ name }) => name)).toEqual(['Beef', 'Tofu'])
  })
})

describe('proteinChoices', () => {
  const doc = apply(start, removeProtein('tofu'), removeProtein('beef'))
  const choices = (keptIds: string[]) => proteinChoices(doc, keptIds).map(({ name }) => name)

  test('offers the proteins in use', () => {
    expect(proteinChoices(doc, [])).toEqual(activeProteins(doc))
  })

  test('adds the removed proteins the recipe was saved with, after the ones in use', () => {
    expect(choices(['tofu', 'pork', 'gone'])).toEqual(['Chicken', 'Fish', 'Pork', 'Tofu'])
    expect(choices(['tofu', 'beef'])).toEqual(['Chicken', 'Fish', 'Pork', 'Beef', 'Tofu'])
  })
})

describe('proteinNameError', () => {
  test('accepts a name that is free', () => {
    expect(proteinNameError(start, 'Lamb')).toBeUndefined()
  })

  test('asks for a name when there is no letter or number in it', () => {
    expect(proteinNameError(start, '')).toBe('Type a name.')
    expect(proteinNameError(start, '  - / ')).toBe('Type a name.')
  })

  test('names the protein in use that already has the name', () => {
    expect(proteinNameError(start, 'chicken')).toBe('You already have Chicken.')
    expect(proteinNameError(start, ' CHICKEN! ')).toBe('You already have Chicken.')
  })

  test('lets a protein keep its own name while it is renamed', () => {
    expect(proteinNameError(start, 'chicken', 'chicken')).toBeUndefined()
    expect(proteinNameError(start, 'Beef', 'chicken')).toBe('You already have Beef.')
  })

  test('accepts the name of a removed protein', () => {
    expect(proteinNameError(apply(start, removeProtein('beef')), 'Beef')).toBeUndefined()
  })
})

describe('bringsProteinBack', () => {
  const doc = apply(start, addProtein('Lamb'), removeProtein('lamb'))

  test('is true for the name of a removed protein, however it is typed', () => {
    expect(bringsProteinBack(doc, 'Lamb')).toBe(true)
    expect(bringsProteinBack(doc, ' lamb ')).toBe(true)
  })

  test('is false for a name that was never used', () => {
    expect(bringsProteinBack(doc, 'Duck')).toBe(false)
  })
})

describe('linkHost', () => {
  test('gives the site of a web address, without the www', () => {
    expect(linkHost('https://www.youtube.com/watch?v=abc')).toBe('youtube.com')
    expect(linkHost('http://example.com/beef-stew')).toBe('example.com')
  })

  test('gives nothing for text that is not a web address', () => {
    expect(linkHost('beef stew')).toBeNull()
    expect(linkHost('javascript:alert(1)')).toBeNull()
    expect(linkHost('mailto:someone@example.com')).toBeNull()
  })
})
