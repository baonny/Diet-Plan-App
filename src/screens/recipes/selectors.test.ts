import { describe, expect, test } from 'vitest'
import { markCooked } from '../../core/dishes'
import { emptyDoc, putRow } from '../../core/doc'
import {
  activeProteins,
  addProtein,
  removeProtein,
  removeProteinForGood,
} from '../../core/proteins'
import { removeRecipe, removeRecipeForGood, saveRecipe } from '../../core/recipes'
import type { Command, Dish, Doc, Plan } from '../../core/types'
import {
  bringsProteinBack,
  findRecipe,
  linkHost,
  proteinChoices,
  proteinNameError,
  recipeSections,
  recipesWithoutProtein,
  shownRecipes,
  waitingDishes,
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

  test('finds nothing for a recipe that was removed for good', () => {
    const gone = apply(doc, removeRecipe('stew'), removeRecipeForGood('stew'))
    expect(findRecipe(gone, 'stew')).toBeUndefined()
  })

  test('finds nothing for an id that is not a recipe', () => {
    expect(findRecipe(doc, undefined)).toBeUndefined()
    expect(findRecipe(doc, null)).toBeUndefined()
    expect(findRecipe(doc, 'nope')).toBeUndefined()
    // Words every object knows must not be mistaken for a recipe.
    expect(findRecipe(doc, 'constructor')).toBeUndefined()
    expect(findRecipe(doc, 'toString')).toBeUndefined()
  })
})

function dish(id: string, recipeId: string, planId = 'now'): Dish {
  return { id, updatedAt: 1, deleted: false, planId, recipeId, groupId: 'g', outcome: null }
}

function week(id: string, startDate: string): Plan {
  const groups = [{ id: 'g', proteinIds: ['beef', 'chicken'], count: 7 }]
  return { id, updatedAt: 1, deleted: false, kind: 'week', startDate, groups }
}

/** A plan in use on 30 December that holds the stew twice and the curry once, and an older plan. */
function withPlans(doc: Doc): Doc {
  const plans = [week('now', '2026-12-28'), week('old', '2026-12-14')]
  const dishes = [
    dish('d1', 'stew'),
    dish('d2', 'stew'),
    dish('d3', 'curry'),
    dish('d4', 'tacos', 'old'),
  ]
  const planned = plans.reduce((next, plan) => putRow(next, 'plans', plan), doc)
  return dishes.reduce((next, row) => putRow(next, 'dishes', row), planned)
}

describe('shownRecipes and recipeSections', () => {
  const doc = withPlans(
    apply(
      start,
      recipe('stew', 'Beef stew', 'beef'),
      recipe('burger', 'Burger', 'beef'),
      recipe('curry', 'Chicken curry', 'chicken'),
    ),
  )
  const names = (search: string, order: 'name' | 'longest' | 'most' = 'name') =>
    recipeSections(doc, search, order).map(({ protein, recipes }) => [
      protein.name,
      ...recipes.map(({ name }) => name),
    ])

  test('without a search, every protein is listed, also one with no recipes', () => {
    expect(names('')).toEqual([
      ['Beef', 'Beef stew', 'Burger'],
      ['Chicken', 'Chicken curry'],
      ['Fish'],
      ['Pork'],
      ['Tofu'],
    ])
    expect(names('   ')).toHaveLength(5)
  })

  test('a search keeps the recipes that fit and the proteins that have one', () => {
    expect(names('bu')).toEqual([['Beef', 'Burger']])
    expect(names('c')).toEqual([['Chicken', 'Chicken curry']])
    expect(names('pizza')).toEqual([])
  })

  test('lists the recipes of a protein in the order asked for', () => {
    const cooked = apply(doc, markCooked('d1'))
    const beef = (order: 'name' | 'longest' | 'most') =>
      recipeSections(cooked, '', order)[0]?.recipes.map(({ name }) => name)
    expect(beef('name')).toEqual(['Beef stew', 'Burger'])
    expect(beef('longest')).toEqual(['Burger', 'Beef stew'])
    expect(beef('most')).toEqual(['Beef stew', 'Burger'])
  })

  test('shownRecipes does the same for any list of recipes', () => {
    const all = Object.values(doc.recipes)
    expect(shownRecipes(doc, all, 'b', 'name').map(({ name }) => name)).toEqual([
      'Beef stew',
      'Burger',
    ])
  })
})

describe('waitingDishes', () => {
  const doc = withPlans(apply(start, recipe('stew', 'Beef stew', 'beef')))
  const ids = (next: Doc, recipeId: string, today = '2026-12-30') =>
    waitingDishes(next, recipeId, today).map(({ id }) => id)

  test('lists the dishes of the recipe that wait on the plan in use today', () => {
    expect(ids(doc, 'stew')).toEqual(['d1', 'd2'])
    expect(ids(doc, 'curry')).toEqual(['d3'])
  })

  test('leaves out a dish that is cooked', () => {
    expect(ids(apply(doc, markCooked('d1')), 'stew')).toEqual(['d2'])
  })

  test('leaves out the dishes of other plans, and has none when no plan is in use', () => {
    expect(ids(doc, 'tacos')).toEqual([])
    expect(ids(doc, 'stew', '2027-02-01')).toEqual([])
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

  test('does not offer a protein that was removed for good', () => {
    const gone = apply(doc, removeProteinForGood('tofu'))
    expect(proteinChoices(gone, ['tofu', 'beef']).map(({ name }) => name)).toEqual([
      'Chicken',
      'Fish',
      'Pork',
      'Beef',
    ])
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

  test('is false for a protein that was removed for good: adding the name makes a new one', () => {
    expect(bringsProteinBack(apply(doc, removeProteinForGood('lamb')), 'Lamb')).toBe(false)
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
