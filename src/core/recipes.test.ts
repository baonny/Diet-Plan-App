import { assert, describe, expect, test } from 'vitest'
import { emptyDoc, parseDoc } from './doc'
import { addProtein, removeProtein } from './proteins'
import {
  copyDraft,
  draftOf,
  matchesSearch,
  parseIngredientLines,
  photosInUse,
  photosToErase,
  recipesByProtein,
  removeRecipe,
  removeRecipeForGood,
  removedRecipes,
  restoreRecipe,
  saveRecipe,
  validateRecipe,
  type RecipeDraft,
  type RecipeInput,
} from './recipes'
import type { Command, Doc, Recipe } from './types'

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

/** Every doc in these tests is frozen, so a function that changed its input would throw. */
function apply(doc: Doc, command: Command, stamp = 5): Doc {
  return deepFreeze(command(deepFreeze(doc), { stamp, today: '2026-12-30', newId: () => 'unused' }))
}

const start = deepFreeze(emptyDoc())

function draft(changes: Partial<RecipeDraft> = {}): RecipeDraft {
  return deepFreeze({
    name: 'Beef stew',
    mainProteinId: 'beef',
    otherProteinIds: [],
    ingredients: [],
    steps: [],
    link: '',
    photoId: null,
    notes: '',
    ...changes,
  })
}

function input(name: string, mainProteinId = 'beef'): RecipeInput {
  return deepFreeze({
    name,
    mainProteinId,
    otherProteinIds: [],
    ingredients: [],
    steps: [],
    link: null,
    photoId: null,
  })
}

describe('validateRecipe', () => {
  test('tidies up what was typed', () => {
    const typed = draft({
      name: '  Beef stew ',
      otherProteinIds: ['pork', 'beef', 'pork', 'tofu'],
      ingredients: [
        { name: ' Stewing beef ', amount: ' 500 g ' },
        { name: 'Salt', amount: '  ' },
        { name: '  ', amount: '2 tbsp' },
      ],
      steps: [' Brown the beef. ', '', '   ', 'Simmer for two hours.'],
      link: '   ',
      photoId: 'photo-1',
    })

    expect(validateRecipe(start, typed)).toEqual({
      ok: true,
      input: {
        name: 'Beef stew',
        mainProteinId: 'beef',
        otherProteinIds: ['pork', 'tofu'],
        ingredients: [
          { name: 'Stewing beef', amount: '500 g' },
          { name: 'Salt', amount: null },
        ],
        steps: ['Brown the beef.', 'Simmer for two hours.'],
        link: null,
        photoId: 'photo-1',
      },
    })
  })

  test('keeps a link to a website or a video', () => {
    const video = validateRecipe(start, draft({ link: ' https://youtu.be/abc123?t=42 ' }))
    expect(video).toMatchObject({ ok: true, input: { link: 'https://youtu.be/abc123?t=42' } })

    const website = validateRecipe(start, draft({ link: 'http://example.com/beef-stew' }))
    expect(website).toMatchObject({ ok: true, input: { link: 'http://example.com/beef-stew' } })
  })

  test('asks for a name', () => {
    expect(validateRecipe(start, draft({ name: '   ' }))).toEqual({
      ok: false,
      errors: { name: 'Give the recipe a name.' },
    })
  })

  test('asks for a main protein when none is chosen or it does not exist', () => {
    const errors = { mainProteinId: 'Choose the main protein.' }
    expect(validateRecipe(start, draft({ mainProteinId: '' }))).toEqual({ ok: false, errors })
    expect(validateRecipe(start, draft({ mainProteinId: 'unicorn' }))).toEqual({
      ok: false,
      errors,
    })
  })

  test('lets an older recipe keep a main protein that was removed since', () => {
    const withoutBeef = apply(start, removeProtein('beef'))
    expect(validateRecipe(withoutBeef, draft())).toMatchObject({ ok: true })
  })

  test('asks for a full web address when the link is something else', () => {
    const errors = {
      link: 'Use a full web address that starts with https:// or http://, or leave it empty.',
    }
    for (const link of [
      'youtube.com/watch?v=abc',
      'see the blue cookbook',
      'ftp://example.com/stew',
      'javascript:alert(1)',
      'https://',
    ]) {
      expect(validateRecipe(start, draft({ link }))).toEqual({ ok: false, errors })
    }
  })

  test('reports every problem at once', () => {
    const typed = draft({ name: '', mainProteinId: '', link: 'nope' })
    expect(validateRecipe(start, typed)).toEqual({
      ok: false,
      errors: {
        name: expect.any(String),
        mainProteinId: expect.any(String),
        link: expect.any(String),
      },
    })
  })
})

describe('saveRecipe', () => {
  test('creates a recipe under the id it is given', () => {
    const stew: RecipeInput = deepFreeze({
      name: 'Beef stew',
      mainProteinId: 'beef',
      otherProteinIds: ['pork'],
      ingredients: [{ name: 'Stewing beef', amount: '500 g' }],
      steps: ['Brown the beef.'],
      link: 'https://example.com/stew',
      photoId: 'photo-1',
    })
    const doc = apply(start, saveRecipe('r1', stew), 7)
    expect(doc.recipes.r1).toEqual({ ...stew, id: 'r1', updatedAt: 7, deleted: false })
  })

  test('updates a recipe that is already there and leaves the others alone', () => {
    const before = apply(
      apply(start, saveRecipe('r1', input('Stew')), 5),
      saveRecipe('r2', input('Curry')),
      6,
    )
    const after = apply(before, saveRecipe('r1', input('Beef stew', 'pork')), 9)
    expect(after.recipes.r1).toMatchObject({
      name: 'Beef stew',
      mainProteinId: 'pork',
      updatedAt: 9,
    })
    expect(after.recipes.r2).toBe(before.recipes.r2)
    expect(Object.keys(after.recipes)).toEqual(['r1', 'r2'])
  })

  test('editing a removed recipe leaves it removed', () => {
    const removed = apply(apply(start, saveRecipe('r1', input('Stew'))), removeRecipe('r1'))
    const edited = apply(removed, saveRecipe('r1', input('Beef stew')), 9)
    expect(edited.recipes.r1).toMatchObject({ name: 'Beef stew', deleted: true, updatedAt: 9 })
  })

  test('a recipe tidied by validateRecipe passes the check that synced data goes through', () => {
    const typed = draft({
      otherProteinIds: ['pork'],
      ingredients: [
        { name: 'Salt', amount: ' ' },
        { name: ' ', amount: ' ' },
      ],
      steps: ['Simmer.', ' '],
      link: ' ',
    })
    const result = validateRecipe(start, typed)
    assert(result.ok)
    const doc = apply(start, saveRecipe('r1', result.input))
    expect(parseDoc(JSON.parse(JSON.stringify(doc)))).toEqual({ ok: true, doc })
  })
})

describe('removeRecipe and restoreRecipe', () => {
  const saved = apply(start, saveRecipe('r1', input('Stew')), 5)

  test('removing hides a recipe but keeps its row, and restoring undoes it', () => {
    const removed = apply(saved, removeRecipe('r1'), 7)
    expect(removed.recipes.r1).toEqual({ ...saved.recipes.r1, updatedAt: 7, deleted: true })

    const restored = apply(removed, restoreRecipe('r1'), 9)
    expect(restored.recipes.r1).toEqual({ ...saved.recipes.r1, updatedAt: 9, deleted: false })
  })

  test('nothing changes when the recipe is missing or already that way', () => {
    expect(apply(saved, removeRecipe('nope'))).toBe(saved)
    expect(apply(saved, restoreRecipe('nope'))).toBe(saved)
    expect(apply(saved, restoreRecipe('r1'))).toBe(saved)

    const removed = apply(saved, removeRecipe('r1'))
    expect(apply(removed, removeRecipe('r1'))).toBe(removed)
  })
})

describe('recipesByProtein', () => {
  /** Section names with their recipe names, in the order the screen would show them. */
  function listing(doc: Doc): [string, string[]][] {
    return recipesByProtein(doc).map(({ protein, recipes }) => [
      protein.name,
      recipes.map((recipe) => recipe.name),
    ])
  }

  const commands: Command[] = [
    saveRecipe('r1', input('stew')),
    saveRecipe('r2', input('Chilli')),
    saveRecipe('r3', input('Burgers')),
    saveRecipe('r4', input('Fish pie', 'fish')),
    saveRecipe('r5', input('Mapo tofu', 'tofu')),
  ]
  const cookbook = commands.reduce((doc, command) => apply(doc, command), start)

  test('groups recipes under their main protein, both from A to Z', () => {
    expect(listing(cookbook)).toEqual([
      ['Beef', ['Burgers', 'Chilli', 'stew']],
      ['Chicken', []],
      ['Fish', ['Fish pie']],
      ['Pork', []],
      ['Tofu', ['Mapo tofu']],
    ])
  })

  test('leaves out removed recipes', () => {
    const doc = apply(apply(cookbook, removeRecipe('r2')), removeRecipe('r4'))
    expect(listing(doc)).toEqual([
      ['Beef', ['Burgers', 'stew']],
      ['Chicken', []],
      ['Fish', []],
      ['Pork', []],
      ['Tofu', ['Mapo tofu']],
    ])
  })

  test('puts removed proteins last, from A to Z, and only while they still have recipes', () => {
    const changes: Command[] = [
      addProtein('Eggs'),
      saveRecipe('r6', input('Omelette', 'eggs')),
      removeProtein('tofu'),
      removeProtein('eggs'),
      removeProtein('pork'),
    ]
    const doc = changes.reduce((current, command) => apply(current, command), cookbook)
    expect(listing(doc)).toEqual([
      ['Beef', ['Burgers', 'Chilli', 'stew']],
      ['Chicken', []],
      ['Fish', ['Fish pie']],
      ['Eggs', ['Omelette']],
      ['Tofu', ['Mapo tofu']],
    ])

    const tofuRecipeGone = apply(doc, removeRecipe('r5'))
    expect(listing(tofuRecipeGone).map(([name]) => name)).toEqual([
      'Beef',
      'Chicken',
      'Fish',
      'Eggs',
    ])
  })
})

describe('parseIngredientLines', () => {
  test('reads a list pasted from a website', () => {
    const pasted = `
      Ingredients:
      - 500g beef mince
      - 2 tbsp olive oil
      * 1 onion, finely chopped
      • 2-3 cloves garlic
      1. 1/2 cup red wine
      2) ½ tsp salt
      1 1/2 cups beef stock
      400 g chopped tomatoes

      Salt and pepper, to taste
      2 large eggs
    `
    expect(parseIngredientLines(pasted)).toEqual([
      { name: 'Ingredients:', amount: '' },
      { name: 'beef mince', amount: '500g' },
      { name: 'olive oil', amount: '2 tbsp' },
      { name: 'onion, finely chopped', amount: '1' },
      { name: 'garlic', amount: '2-3 cloves' },
      { name: 'red wine', amount: '1/2 cup' },
      { name: 'salt', amount: '½ tsp' },
      { name: 'beef stock', amount: '1 1/2 cups' },
      { name: 'chopped tomatoes', amount: '400 g' },
      { name: 'Salt and pepper, to taste', amount: '' },
      { name: 'large eggs', amount: '2' },
    ])
  })

  test('reads decimals, ranges and units in capitals', () => {
    expect(
      parseIngredientLines('1.5 kg potatoes\n1½ cups milk\n2 – 3 carrots\n2 Tbsp butter'),
    ).toEqual([
      { name: 'potatoes', amount: '1.5 kg' },
      { name: 'milk', amount: '1½ cups' },
      { name: 'carrots', amount: '2 – 3' },
      { name: 'butter', amount: '2 Tbsp' },
    ])
  })

  test('only takes a unit that is a whole word from its list', () => {
    expect(
      parseIngredientLines('1 lemon\n2 garlic bulbs\n1 candy bar\n2 gallons soy sauce'),
    ).toEqual([
      { name: 'lemon', amount: '1' },
      { name: 'garlic bulbs', amount: '2' },
      { name: 'candy bar', amount: '1' },
      { name: 'gallons soy sauce', amount: '2' },
    ])
  })

  test('reads units that are spelled out or end in a full stop', () => {
    const pasted = [
      '2 tablespoons soy sauce',
      '1 teaspoon sugar',
      '500 grams beef mince',
      '1 kilogram potatoes',
      '250 millilitres cream',
      '1 liter stock',
      '8 ounces mushrooms',
      '1 pound carrots',
      '2 tins chopped tomatoes',
      '2 pinches salt',
      '2 bunches coriander',
      '1 lb. butter',
      '1/2 tsp. pepper',
    ]
    expect(parseIngredientLines(pasted.join('\n'))).toEqual([
      { name: 'soy sauce', amount: '2 tablespoons' },
      { name: 'sugar', amount: '1 teaspoon' },
      { name: 'beef mince', amount: '500 grams' },
      { name: 'potatoes', amount: '1 kilogram' },
      { name: 'cream', amount: '250 millilitres' },
      { name: 'stock', amount: '1 liter' },
      { name: 'mushrooms', amount: '8 ounces' },
      { name: 'carrots', amount: '1 pound' },
      { name: 'chopped tomatoes', amount: '2 tins' },
      { name: 'salt', amount: '2 pinches' },
      { name: 'coriander', amount: '2 bunches' },
      { name: 'butter', amount: '1 lb.' },
      { name: 'pepper', amount: '1/2 tsp.' },
    ])
  })

  test('drops the tick boxes and dashes that recipe sites put in front of a line', () => {
    expect(
      parseIngredientLines('▢ 2 eggs\n☐ 1 cup flour\n□ Salt\n– 1 onion\n— Pepper\n▢\n---'),
    ).toEqual([
      { name: 'eggs', amount: '2' },
      { name: 'flour', amount: '1 cup' },
      { name: 'Salt', amount: '' },
      { name: 'onion', amount: '1' },
      { name: 'Pepper', amount: '' },
    ])
  })

  test('keeps a line whole when it does not start with a clear quantity', () => {
    const lines = ['5-spice powder', '2% milk', 'a pinch of salt', 'Juice of 1 lemon', '200g', '3']
    expect(parseIngredientLines(lines.join('\n'))).toEqual(
      lines.map((name) => ({ name, amount: '' })),
    )
  })

  test('tells a numbered line from a decimal amount', () => {
    expect(parseIngredientLines('1. 5 kg potatoes\n2.5 kg carrots')).toEqual([
      { name: 'potatoes', amount: '5 kg' },
      { name: 'carrots', amount: '2.5 kg' },
    ])
  })

  test('skips blank lines and copes with Windows line endings', () => {
    expect(parseIngredientLines('2 eggs\r\n\r\n   \r\n  flour  \r\n')).toEqual([
      { name: 'eggs', amount: '2' },
      { name: 'flour', amount: '' },
    ])
    expect(parseIngredientLines('')).toEqual([])
  })
})

describe('draftOf', () => {
  test('starts a new recipe with every field empty', () => {
    expect(draftOf()).toEqual({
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

  test('a saved recipe comes back unchanged after editing nothing', () => {
    const input = {
      name: 'Beef stew',
      mainProteinId: 'beef',
      otherProteinIds: ['tofu'],
      ingredients: [
        { name: 'Beef', amount: '500 g' },
        { name: 'Salt', amount: null },
      ],
      steps: ['Brown the beef.', 'Simmer.'],
      link: 'https://example.com/stew',
      photoId: 'photo-1',
      notes: 'Better the next day.',
    }
    const saved = saveRecipe('stew', input)(emptyDoc(), {
      stamp: 5,
      today: '2027-01-05',
      newId: () => 'unused',
    })
    const check = validateRecipe(saved, draftOf(saved.recipes.stew))
    expect(check).toEqual({ ok: true, input })
  })
})

describe('notes on a recipe', () => {
  test('are tidied and saved with the recipe', () => {
    const result = validateRecipe(start, draft({ notes: '  Double the garlic.\nGood with rice. ' }))
    assert(result.ok)
    expect(result.input.notes).toBe('Double the garlic.\nGood with rice.')
    const doc = apply(start, saveRecipe('r1', result.input))
    expect(parseDoc(JSON.parse(JSON.stringify(doc)))).toEqual({ ok: true, doc })
    expect(draftOf(doc.recipes.r1).notes).toBe('Double the garlic.\nGood with rice.')
  })

  test('a recipe without notes is saved without the field, as before', () => {
    const result = validateRecipe(start, draft({ notes: '   ' }))
    assert(result.ok)
    expect(result.input).not.toHaveProperty('notes')
  })
})

describe('copyDraft', () => {
  test('fills the form with the recipe, named as a copy', () => {
    const stew: RecipeInput = {
      name: 'Beef stew',
      mainProteinId: 'beef',
      otherProteinIds: ['pork'],
      ingredients: [{ name: 'Salt', amount: null }],
      steps: ['Simmer.'],
      link: 'https://example.com/stew',
      photoId: 'photo-1',
      notes: 'Better the next day.',
    }
    const doc = apply(start, saveRecipe('r1', stew))
    expect(copyDraft(doc.recipes.r1 as Recipe)).toEqual({
      ...draftOf(doc.recipes.r1),
      name: 'Beef stew (copy)',
    })
    const check = validateRecipe(doc, copyDraft(doc.recipes.r1 as Recipe))
    expect(check).toEqual({ ok: true, input: { ...stew, name: 'Beef stew (copy)' } })
  })
})

describe('removeRecipeForGood', () => {
  const stew: RecipeInput = {
    name: 'Beef stew',
    mainProteinId: 'beef',
    otherProteinIds: ['pork'],
    ingredients: [{ name: 'Salt', amount: null }],
    steps: ['Simmer.'],
    link: 'https://example.com/stew',
    photoId: 'photo-1',
    notes: 'Better the next day.',
  }
  const saved = apply(apply(start, saveRecipe('r1', stew)), saveRecipe('r2', input('Curry')))
  const removed = apply(saved, removeRecipe('r1'), 7)
  const gone = apply(removed, removeRecipeForGood('r1'), 9)

  test('empties the recipe and keeps a marker with its name, main protein and photo id', () => {
    expect(gone.recipes.r1).toEqual({
      id: 'r1',
      updatedAt: 9,
      deleted: true,
      gone: true,
      name: 'Beef stew',
      mainProteinId: 'beef',
      otherProteinIds: [],
      ingredients: [],
      steps: [],
      link: null,
      photoId: 'photo-1',
    })
    expect(gone.recipes.r2).toBe(saved.recipes.r2)
    expect(parseDoc(JSON.parse(JSON.stringify(gone)))).toEqual({ ok: true, doc: gone })
  })

  test('only a removed recipe can go for good', () => {
    expect(apply(saved, removeRecipeForGood('r1'))).toBe(saved)
    expect(apply(saved, removeRecipeForGood('nope'))).toBe(saved)
    expect(apply(gone, removeRecipeForGood('r1'))).toBe(gone)
  })

  test('nothing brings it back: not restoring, not saving it again', () => {
    expect(apply(gone, restoreRecipe('r1'))).toBe(gone)
    expect(apply(gone, removeRecipe('r1'))).toBe(gone)
    expect(apply(gone, saveRecipe('r1', stew))).toBe(gone)
  })

  test('removedRecipes lists what can still come back, A to Z', () => {
    const both = apply(removed, removeRecipe('r2'))
    expect(removedRecipes(both).map((recipe) => recipe.name)).toEqual(['Beef stew', 'Curry'])
    expect(removedRecipes(gone)).toEqual([])
  })
})

describe('photos', () => {
  const withPhoto = (name: string, photoId: string | null) => ({ ...input(name), photoId })
  const saved = [
    saveRecipe('stew', withPhoto('Stew', 'photo-stew')),
    saveRecipe('curry', withPhoto('Curry', 'photo-curry')),
    saveRecipe('copy', withPhoto('Curry (copy)', 'photo-curry')),
    saveRecipe('plain', withPhoto('Plain', null)),
    removeRecipe('stew'),
    removeRecipe('curry'),
  ].reduce((doc, command) => apply(doc, command), start)

  test('a removed recipe still needs its photo, so nothing is erased', () => {
    expect(photosInUse(saved).toSorted()).toEqual(['photo-curry', 'photo-stew'])
    expect(photosToErase(saved)).toEqual([])
  })

  test('the photo of a recipe gone for good is to erase', () => {
    const gone = apply(saved, removeRecipeForGood('stew'))
    expect(photosInUse(gone)).toEqual(['photo-curry'])
    expect(photosToErase(gone)).toEqual(['photo-stew'])
  })

  test('unless another recipe still shows the same photo', () => {
    const gone = apply(saved, removeRecipeForGood('curry'))
    expect(photosToErase(gone)).toEqual([])
    const copyGone = apply(apply(gone, removeRecipe('copy')), removeRecipeForGood('copy'))
    expect(photosToErase(copyGone)).toEqual(['photo-curry'])
  })
})

describe('matchesSearch', () => {
  const stew: Recipe = {
    ...input('Beef Stew'),
    id: 'stew',
    updatedAt: 1,
    deleted: false,
    ingredients: [
      { name: 'Jalapeño', amount: '1' },
      { name: 'Red onion', amount: null },
    ],
  }

  test('finds a recipe by a part of its name, whatever the capitals', () => {
    expect(matchesSearch(stew, 'stew')).toBe(true)
    expect(matchesSearch(stew, ' BEE ')).toBe(true)
    expect(matchesSearch(stew, 'curry')).toBe(false)
  })

  test('finds a recipe by an ingredient, with or without accents', () => {
    expect(matchesSearch(stew, 'onion')).toBe(true)
    expect(matchesSearch(stew, 'jalapeno')).toBe(true)
    expect(matchesSearch(stew, 'garlic')).toBe(false)
  })

  test('every word typed must be found, in the name or in an ingredient', () => {
    expect(matchesSearch(stew, 'onion stew')).toBe(true)
    expect(matchesSearch(stew, 'red beef')).toBe(true)
    expect(matchesSearch(stew, 'onion curry')).toBe(false)
  })

  test('an empty search fits every recipe', () => {
    expect(matchesSearch(stew, '')).toBe(true)
    expect(matchesSearch(stew, '   ')).toBe(true)
  })
})
