import { describe, expect, test } from 'vitest'
import { copyDraft, draftOf } from '../../core/recipes'
import type { Recipe } from '../../core/types'
import { isChanged, startDraft, toRow, withoutStepNumbers, type FormDraft } from './formDraft'

const curry: Recipe = {
  id: 'curry',
  updatedAt: 1,
  deleted: false,
  name: 'Chicken curry',
  mainProteinId: 'chicken',
  otherProteinIds: ['tofu'],
  ingredients: [
    { name: 'Chicken thighs', amount: '600 g' },
    { name: 'Olive oil', amount: null },
  ],
  steps: ['Fry the onion.', 'Add the chicken.'],
  link: 'https://example.com/curry',
  photoId: 'photo-1',
}

function stepsOf(lines: string[]): string[] {
  return withoutStepNumbers({ ...startDraft(), steps: lines }).steps
}

describe('startDraft', () => {
  test('starts a new recipe empty', () => {
    expect(startDraft()).toEqual({
      name: '',
      mainProteinId: '',
      otherProteinIds: [],
      ingredients: [],
      steps: [],
      link: '',
      photoId: null,
      notes: '',
    })
  })

  test('picks the given main protein for a new recipe', () => {
    expect(startDraft(undefined, 'beef').mainProteinId).toBe('beef')
  })

  test('keeps the main protein of a saved recipe', () => {
    expect(startDraft(draftOf(curry), 'beef').mainProteinId).toBe('chicken')
  })

  test('gives every ingredient row its own id', () => {
    const [first, second] = startDraft(draftOf(curry)).ingredients
    expect(first).toMatchObject({ name: 'Chicken thighs', amount: '600 g' })
    expect(second).toMatchObject({ name: 'Olive oil', amount: '' })
    expect(first?.id).not.toBe(second?.id)
  })

  test('starts a copy with everything the recipe has, under a name of its own', () => {
    const copy = startDraft(copyDraft(curry))
    expect(copy).toMatchObject({
      name: 'Chicken curry (copy)',
      mainProteinId: 'chicken',
      otherProteinIds: ['tofu'],
      steps: curry.steps,
      link: curry.link,
      photoId: 'photo-1',
    })
    expect(copy.ingredients).toHaveLength(2)
  })
})

describe('withoutStepNumbers', () => {
  test('takes off the numbering typed in front of a step', () => {
    expect(
      stepsOf(['1. Fry the onion.', '2) Add the chicken.', 'Step 3: Simmer.', 'STEP 4. Serve.']),
    ).toEqual(['Fry the onion.', 'Add the chicken.', 'Simmer.', 'Serve.'])
  })

  test('takes off the spaces around a step', () => {
    expect(stepsOf(['   12.   Rest the meat.  '])).toEqual(['Rest the meat.'])
  })

  test('leaves a step that only starts with a number as it is', () => {
    const steps = ['2 eggs go in last.', '1.5 hours in the oven.', '10:30 start the rice.']
    expect(stepsOf(steps)).toEqual(steps)
  })

  test('empties a line that holds nothing but a number', () => {
    expect(stepsOf(['3.', 'Step 4:'])).toEqual(['', ''])
  })
})

describe('isChanged', () => {
  const start = startDraft(draftOf(curry))
  const changed = (now: Partial<FormDraft>) => isChanged(start, { ...start, ...now })

  test('is false for a form nobody touched', () => {
    expect(isChanged(start, start)).toBe(false)
    expect(isChanged(startDraft(), startDraft())).toBe(false)
  })

  test('is true for each thing that can be changed', () => {
    expect(changed({ name: 'Chicken curry!' })).toBe(true)
    expect(changed({ mainProteinId: 'beef' })).toBe(true)
    expect(changed({ otherProteinIds: [] })).toBe(true)
    expect(changed({ link: '' })).toBe(true)
    expect(changed({ photoId: null })).toBe(true)
    expect(changed({ notes: 'Less salt next time.' })).toBe(true)
    expect(changed({ steps: ['Fry the onion.'] })).toBe(true)
    expect(changed({ ingredients: start.ingredients.slice(1) })).toBe(true)
    expect(
      changed({ ingredients: [...start.ingredients, toRow({ name: 'Rice', amount: '' })] }),
    ).toBe(true)
  })

  test('does not count a row that was added and left empty', () => {
    expect(changed({ ingredients: [...start.ingredients, toRow({ name: '', amount: '' })] })).toBe(
      false,
    )
  })

  test('does not count a row that was typed again as it was', () => {
    const retyped = start.ingredients.map(({ name, amount }) => toRow({ name, amount }))
    expect(changed({ ingredients: retyped })).toBe(false)
  })

  test('does not count a steps box that was typed in and emptied again', () => {
    const empty = startDraft()
    expect(isChanged(empty, { ...empty, steps: [''] })).toBe(false)
  })

  test('does not count the order the other proteins were ticked in', () => {
    const two = { ...start, otherProteinIds: ['tofu', 'pork'] }
    expect(isChanged(two, { ...two, otherProteinIds: ['pork', 'tofu'] })).toBe(false)
  })
})
