import { describe, expect, test } from 'vitest'
import { emptyDoc, putRow } from '../../core/doc'
import type { Dish, Doc, Recipe } from '../../core/types'
import { recipesWithoutIngredients } from './withoutIngredients'

function recipe(id: string, name: string, ingredients: string[] = []): Recipe {
  return {
    id,
    updatedAt: 1,
    deleted: false,
    name,
    mainProteinId: 'beef',
    otherProteinIds: [],
    ingredients: ingredients.map((ingredient) => ({ name: ingredient, amount: null })),
    steps: [],
    link: null,
    photoId: null,
  }
}

function dish(id: string, recipeId: string, changes: Partial<Dish> = {}): Dish {
  return {
    id,
    updatedAt: 1,
    deleted: false,
    planId: 'plan',
    recipeId,
    groupId: 'group',
    outcome: null,
    ...changes,
  }
}

function docWith(recipes: Recipe[], dishes: Dish[]): Doc {
  const withRecipes = recipes.reduce((doc, row) => putRow(doc, 'recipes', row), emptyDoc())
  return dishes.reduce((doc, row) => putRow(doc, 'dishes', row), withRecipes)
}

function names(doc: Doc, planId = 'plan'): string[] {
  return recipesWithoutIngredients(doc, planId).map(({ name }) => name)
}

describe('recipesWithoutIngredients', () => {
  const recipes = [
    recipe('stew', 'Stew', ['Onion']),
    recipe('toast', 'Toast'),
    recipe('eggs', 'Boiled eggs'),
  ]

  test('names the dishes to cook that list no ingredients, A to Z', () => {
    const doc = docWith(recipes, [dish('d1', 'toast'), dish('d2', 'stew'), dish('d3', 'eggs')])
    expect(names(doc)).toEqual(['Boiled eggs', 'Toast'])
  })

  test('names a recipe once, however often it is planned', () => {
    expect(names(docWith(recipes, [dish('d1', 'toast'), dish('d2', 'toast')]))).toEqual(['Toast'])
  })

  test('leaves out dishes that are cooked, swapped for leftovers or taken off', () => {
    const doc = docWith(recipes, [
      dish('d1', 'toast', { outcome: { kind: 'cooked', on: '2026-12-30' } }),
      dish('d2', 'eggs', {
        outcome: { kind: 'leftovers', on: '2026-12-30', fromRecipeId: 'stew' },
      }),
      dish('d3', 'toast', { deleted: true }),
    ])
    expect(names(doc)).toEqual([])
  })

  test('leaves out the dishes of other plans', () => {
    const doc = docWith(recipes, [dish('d1', 'toast', { planId: 'other' })])
    expect(names(doc)).toEqual([])
    expect(names(doc, 'other')).toEqual(['Toast'])
  })

  test('skips a dish whose recipe is missing, and still names a removed recipe', () => {
    const removed = { ...recipe('soup', 'Soup'), deleted: true }
    const doc = docWith([removed], [dish('d1', 'gone'), dish('d2', 'soup')])
    expect(names(doc)).toEqual(['Soup'])
  })
})
