import { describe, expect, test } from 'vitest'
import { markCooked, pickDish, surpriseMe } from './dishes'
import { emptyDoc, planDishes, putRow } from './doc'
import { createPlan } from './plans'
import { removeRecipe, removeRecipeForGood, saveRecipe } from './recipes'
import type { Command, Doc } from './types'
import { undoOf } from './undo'

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

let lastId = 0
function apply(doc: Doc, command: Command, stamp: number): Doc {
  return deepFreeze(
    command(deepFreeze(doc), { stamp, today: '2027-01-05', newId: () => `id-${++lastId}` }),
  )
}

const recipe = (name: string) => ({
  name,
  mainProteinId: 'beef',
  otherProteinIds: [],
  ingredients: [],
  steps: [],
  link: null,
  photoId: null,
})

/** A week plan with a beef group of 3 days, a pork group for the rest, and two beef recipes. */
function planned(): Doc {
  let doc = apply(emptyDoc(), saveRecipe('stew', recipe('Stew')), 1)
  doc = apply(doc, saveRecipe('chili', recipe('Chili')), 2)
  return apply(
    doc,
    createPlan({
      id: 'plan',
      kind: 'week',
      startDate: '2027-01-04',
      groups: [
        { id: 'group', proteinIds: ['beef'], count: 3 },
        { id: 'rest', proteinIds: ['pork'], count: 4 },
      ],
      carryOver: [],
      drop: [],
    }),
    3,
  )
}

describe('undoOf', () => {
  test('puts a changed row back as it was, with a new stamp', () => {
    const before = planned()
    const after = apply(before, removeRecipe('stew'), 10)
    const undone = apply(after, undoOf(before, after), 11)
    expect(undone.recipes.stew).toEqual({ ...before.recipes.stew, updatedAt: 11 })
    expect(undone.recipes.chili).toBe(before.recipes.chili)
  })

  test('a row that the change created is removed, not erased', () => {
    const before = planned()
    const after = apply(before, pickDish('plan', 'group', 'stew'), 10)
    const undone = apply(after, undoOf(before, after), 11)
    expect(planDishes(undone, 'plan')).toEqual([])
    expect(Object.values(undone.dishes)).toHaveLength(1)
  })

  test('takes back every row of a change that wrote several', () => {
    const before = planned()
    const after = apply(
      before,
      surpriseMe('plan', 'group', () => 0),
      10,
    )
    expect(planDishes(after, 'plan')).toHaveLength(3)
    expect(planDishes(apply(after, undoOf(before, after), 11), 'plan')).toEqual([])
  })

  test('leaves alone a row that was changed again since', () => {
    const before = apply(planned(), pickDish('plan', 'group', 'stew'), 9)
    const [dish] = planDishes(before, 'plan')
    const after = apply(before, markCooked(dish!.id), 10)
    // The other device renamed nothing here, but touched the same dish row afterwards.
    const later = putRow(after, 'dishes', { ...after.dishes[dish!.id]!, updatedAt: 12 })
    expect(apply(later, undoOf(before, after), 13)).toEqual(later)
  })

  test('undoing only the first of two changes keeps the second', () => {
    const start = planned()
    const first = apply(start, pickDish('plan', 'group', 'stew'), 10)
    const second = apply(first, pickDish('plan', 'group', 'chili'), 11)
    const undone = apply(second, undoOf(start, first), 12)
    expect(planDishes(undone, 'plan').map((dish) => dish.recipeId)).toEqual(['chili'])
  })

  test('a change that did nothing has nothing to undo', () => {
    const doc = planned()
    expect(apply(doc, undoOf(doc, doc), 10)).toBe(doc)
  })

  test('removing for good cannot be taken back', () => {
    const removed = apply(planned(), removeRecipe('stew'), 10)
    const gone = apply(removed, removeRecipeForGood('stew'), 11)
    expect(apply(gone, undoOf(removed, gone), 12)).toBe(gone)
  })
})
