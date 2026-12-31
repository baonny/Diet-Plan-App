import { describe, expect, test } from 'vitest'
import { emptyDoc, putRow } from '../../core/doc'
import type { Dish, Doc, Recipe } from '../../core/types'
import { dishRows } from './dishRows'

const recipe = (id: string, name: string, mainProteinId: string, deleted = false): Recipe => ({
  id,
  updatedAt: 1,
  deleted,
  name,
  mainProteinId,
  otherProteinIds: [],
  ingredients: [],
  steps: [],
  link: null,
  photoId: null,
})

const dish = (id: string, recipeId: string): Dish => ({
  id,
  updatedAt: 1,
  deleted: false,
  planId: 'plan',
  recipeId,
  groupId: null,
  outcome: null,
})

function docWith(...recipes: Recipe[]): Doc {
  return recipes.reduce((doc, row) => putRow(doc, 'recipes', row), emptyDoc())
}

describe('dishRows', () => {
  test('names each dish and its main protein, A to Z', () => {
    const doc = docWith(
      recipe('stew', 'Beef stew', 'beef'),
      recipe('curry', 'Chicken curry', 'chicken'),
    )
    const dishes = [dish('d1', 'curry'), dish('d2', 'stew')]

    expect(dishRows(doc, dishes)).toEqual([
      { dish: dishes[1], name: 'Beef stew', protein: 'Beef' },
      { dish: dishes[0], name: 'Chicken curry', protein: 'Chicken' },
    ])
  })

  test('a recipe picked twice has a row for each dish', () => {
    const doc = docWith(recipe('stew', 'Beef stew', 'beef'))
    expect(dishRows(doc, [dish('d1', 'stew'), dish('d2', 'stew')])).toHaveLength(2)
  })

  test('says so when the recipe was removed, and still names its protein', () => {
    const doc = docWith(recipe('stew', 'Beef stew', 'beef', true))
    expect(dishRows(doc, [dish('d1', 'stew')])).toEqual([
      expect.objectContaining({ name: 'Beef stew (recipe removed)', protein: 'Beef' }),
    ])
  })

  test('a dish whose recipe is not on this device still gets a row', () => {
    expect(dishRows(emptyDoc(), [dish('d1', 'nowhere')])).toEqual([
      expect.objectContaining({ name: 'Unknown recipe', protein: null }),
    ])
  })
})
