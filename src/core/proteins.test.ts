import { describe, expect, test } from 'vitest'
import { PROTEIN_BANK, emptyDoc, parseDoc } from './doc'
import {
  activeProteins,
  addProtein,
  canRemoveProteinForGood,
  isProteinNameTaken,
  proteinName,
  removeProtein,
  removeProteinForGood,
  removedProteins,
  renameProtein,
  restoreProtein,
  suggestedProteins,
} from './proteins'
import { removeRecipe, saveRecipe, type RecipeInput } from './recipes'
import type { Command, Doc } from './types'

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

/** Like apply, for a change that needs a new id. */
function command(doc: Doc, change: Command, newId: string): Doc {
  return deepFreeze(change(doc, { stamp: 11, today: '2026-12-30', newId: () => newId }))
}

function names(doc: Doc): string[] {
  return activeProteins(doc).map((protein) => protein.name)
}

describe('activeProteins', () => {
  test('lists the proteins in use from A to Z, whatever their capitals', () => {
    const doc = apply(apply(start, addProtein('eggs')), addProtein('Duck'))
    expect(names(doc)).toEqual(['Beef', 'Chicken', 'Duck', 'eggs', 'Fish', 'Pork', 'Tofu'])
  })

  test('leaves out removed proteins', () => {
    expect(names(apply(start, removeProtein('pork')))).toEqual(['Beef', 'Chicken', 'Fish', 'Tofu'])
  })
})

describe('proteinName', () => {
  test('gives the name of a protein, also after it was removed', () => {
    expect(proteinName(start, 'tofu')).toBe('Tofu')
    expect(proteinName(apply(start, removeProtein('tofu')), 'tofu')).toBe('Tofu')
  })

  test('says Unknown when there is no such protein', () => {
    expect(proteinName(start, 'unicorn')).toBe('Unknown')
  })
})

describe('suggestedProteins', () => {
  test('offers the ready-made names that are not in use', () => {
    expect(suggestedProteins(start)).toEqual(PROTEIN_BANK)

    const withEggs = apply(start, addProtein('Eggs'))
    expect(suggestedProteins(withEggs)).not.toContain('Eggs')
    expect(suggestedProteins(withEggs)).toHaveLength(PROTEIN_BANK.length - 1)
  })

  test('offers a name again once that protein is removed', () => {
    const removed = apply(apply(start, addProtein('Eggs')), removeProtein('eggs'))
    expect(suggestedProteins(removed)).toContain('Eggs')
  })

  test('does not offer a name that another protein was renamed to', () => {
    const renamed = apply(start, renameProtein('fish', 'Shrimp'))
    expect(suggestedProteins(renamed)).not.toContain('Shrimp')
  })
})

describe('isProteinNameTaken', () => {
  test('spots a name that is in use, however it is typed', () => {
    expect(isProteinNameTaken(start, 'Chicken')).toBe(true)
    expect(isProteinNameTaken(start, '  chicken ')).toBe(true)
    expect(isProteinNameTaken(start, 'Eggs')).toBe(false)
  })

  test('a removed protein does not hold on to its name', () => {
    expect(isProteinNameTaken(apply(start, removeProtein('chicken')), 'Chicken')).toBe(false)
  })

  test('a protein does not clash with itself', () => {
    expect(isProteinNameTaken(start, 'CHICKEN', 'chicken')).toBe(false)
    expect(isProteinNameTaken(start, 'Beef', 'chicken')).toBe(true)
  })

  test('after a rename the new name is taken and the old name is free again', () => {
    const renamed = apply(start, renameProtein('fish', 'Salmon'))
    expect(isProteinNameTaken(renamed, 'salmon')).toBe(true)
    expect(isProteinNameTaken(renamed, 'Fish')).toBe(false)
    expect(isProteinNameTaken(renamed, 'Salmon', 'fish')).toBe(false)
  })
})

describe('addProtein', () => {
  test('adds a new protein under the id made from its name', () => {
    const doc = apply(start, addProtein('  Beans & lentils '), 7)
    expect(doc.proteins['beans-lentils']).toEqual({
      id: 'beans-lentils',
      updatedAt: 7,
      deleted: false,
      name: 'Beans & lentils',
    })
    expect(doc.proteins.beef).toBe(start.proteins.beef)
  })

  test('adding a removed name again brings that protein back, spelled as typed now', () => {
    const removed = apply(apply(start, addProtein('Eggs'), 5), removeProtein('eggs'), 6)
    const back = apply(removed, addProtein('eggs'), 7)
    expect(back.proteins.eggs).toEqual({ id: 'eggs', updatedAt: 7, deleted: false, name: 'eggs' })
    expect(Object.keys(back.proteins)).toHaveLength(Object.keys(removed.proteins).length)
  })

  test('adding a name that is in use changes nothing', () => {
    expect(apply(start, addProtein('BEEF'), 7)).toBe(start)
    expect(apply(start, addProtein(' beef '), 7)).toBe(start)
  })

  test('the old name of a renamed protein makes a second protein, not a rename back', () => {
    const renamed = apply(start, renameProtein('fish', 'Salmon'), 6)
    const doc = apply(renamed, addProtein('Fish'), 7)
    expect(doc.proteins.fish?.name).toBe('Salmon')
    expect(doc.proteins.unused).toEqual({
      id: 'unused',
      updatedAt: 7,
      deleted: false,
      name: 'Fish',
    })
    expect(names(doc)).toContain('Fish')
    expect(names(doc)).toContain('Salmon')
  })

  test('a protein that was renamed and then removed comes back under its new name', () => {
    const renamed = apply(start, renameProtein('fish', 'Salmon'), 6)
    const removed = apply(renamed, removeProtein('fish'), 7)
    const back = apply(removed, addProtein('salmon'), 8)
    expect(back.proteins.fish).toEqual({ id: 'fish', updatedAt: 8, deleted: false, name: 'salmon' })
    expect(Object.keys(back.proteins)).toHaveLength(Object.keys(removed.proteins).length)
  })

  test('a name with no letters or numbers changes nothing', () => {
    expect(apply(start, addProtein(''))).toBe(start)
    expect(apply(start, addProtein('   '))).toBe(start)
    expect(apply(start, addProtein(' & '))).toBe(start)
  })

  test('a name the data check would drop as an id gets a random id, and is kept', () => {
    for (const name of ['Prototype', 'Constructor']) {
      const doc = apply(start, addProtein(name), 7)
      expect(doc.proteins.unused).toEqual({ id: 'unused', updatedAt: 7, deleted: false, name })
      expect(parseDoc(JSON.parse(JSON.stringify(doc)))).toEqual({ ok: true, doc })
    }
  })
})

describe('renameProtein', () => {
  test('changes the name and keeps the id', () => {
    const doc = apply(start, renameProtein('fish', '  Fish & seafood '), 7)
    expect(doc.proteins.fish).toEqual({
      id: 'fish',
      updatedAt: 7,
      deleted: false,
      name: 'Fish & seafood',
    })
    expect(Object.keys(doc.proteins)).toHaveLength(5)
  })

  test('renames a removed protein without bringing it back', () => {
    const doc = apply(apply(start, removeProtein('fish')), renameProtein('fish', 'Seafood'))
    expect(doc.proteins.fish).toMatchObject({ name: 'Seafood', deleted: true })
  })

  test('a blank name, the same name or a missing protein changes nothing', () => {
    expect(apply(start, renameProtein('fish', '  '))).toBe(start)
    expect(apply(start, renameProtein('fish', ' & '))).toBe(start)
    expect(apply(start, renameProtein('fish', ' Fish '))).toBe(start)
    expect(apply(start, renameProtein('unicorn', 'Horse'))).toBe(start)
  })

  test('the name of another protein in use changes nothing', () => {
    expect(apply(start, renameProtein('fish', 'Tofu'))).toBe(start)
    expect(apply(start, renameProtein('fish', ' tofu! '))).toBe(start)
  })

  test('a protein can be respelled, and can take the name of a removed one', () => {
    expect(apply(start, renameProtein('fish', 'FISH')).proteins.fish?.name).toBe('FISH')
    const doc = apply(apply(start, removeProtein('tofu')), renameProtein('fish', 'Tofu'))
    expect(doc.proteins.fish?.name).toBe('Tofu')
  })
})

describe('removeProtein and restoreProtein', () => {
  test('removing hides a protein but keeps its row, and restoring undoes it', () => {
    const removed = apply(start, removeProtein('pork'), 7)
    expect(removed.proteins.pork).toEqual({ id: 'pork', updatedAt: 7, deleted: true, name: 'Pork' })

    const restored = apply(removed, restoreProtein('pork'), 9)
    expect(restored.proteins.pork).toEqual({
      id: 'pork',
      updatedAt: 9,
      deleted: false,
      name: 'Pork',
    })
  })

  test('nothing changes when the protein is missing or already that way', () => {
    expect(apply(start, removeProtein('unicorn'))).toBe(start)
    expect(apply(start, restoreProtein('unicorn'))).toBe(start)
    expect(apply(start, restoreProtein('pork'))).toBe(start)

    const removed = apply(start, removeProtein('pork'))
    expect(apply(removed, removeProtein('pork'))).toBe(removed)
  })

  test('a protein whose name was taken meanwhile is not restored', () => {
    const taken = apply(apply(start, removeProtein('tofu')), renameProtein('fish', 'Tofu'))
    expect(apply(taken, restoreProtein('tofu'))).toBe(taken)

    const freed = apply(taken, renameProtein('fish', 'Fish'))
    expect(names(apply(freed, restoreProtein('tofu')))).toContain('Tofu')
  })
})

describe('what the protein commands save', () => {
  test('passes the check that synced data goes through', () => {
    const changes = [
      addProtein('Beans & lentils'),
      renameProtein('fish', 'Salmon'),
      removeProtein('pork'),
    ]
    const doc = changes.reduce((current, command) => apply(current, command), start)
    expect(parseDoc(JSON.parse(JSON.stringify(doc)))).toEqual({ ok: true, doc })
  })
})

describe('removeProteinForGood', () => {
  function recipe(mainProteinId: string, otherProteinIds: string[] = []): RecipeInput {
    return {
      name: 'Dinner',
      mainProteinId,
      otherProteinIds,
      ingredients: [],
      steps: [],
      link: null,
      photoId: null,
    }
  }
  const removed = apply(start, removeProtein('pork'), 7)
  const gone = apply(removed, removeProteinForGood('pork'), 9)

  test('leaves a marker that keeps the name, for older plans to show', () => {
    expect(gone.proteins.pork).toEqual({
      id: 'pork',
      updatedAt: 9,
      deleted: true,
      gone: true,
      name: 'Pork',
    })
    expect(proteinName(gone, 'pork')).toBe('Pork')
    expect(parseDoc(JSON.parse(JSON.stringify(gone)))).toEqual({ ok: true, doc: gone })
  })

  test('only a removed protein can go for good', () => {
    expect(canRemoveProteinForGood(start, 'pork')).toBe(false)
    expect(apply(start, removeProteinForGood('pork'))).toBe(start)
    expect(canRemoveProteinForGood(start, 'unicorn')).toBe(false)
    expect(canRemoveProteinForGood(removed, 'pork')).toBe(true)
    expect(canRemoveProteinForGood(gone, 'pork')).toBe(false)
    expect(apply(gone, removeProteinForGood('pork'))).toBe(gone)
  })

  test('not while a recipe in use has it as its main protein', () => {
    const inUse = apply(removed, saveRecipe('ribs', recipe('pork')))
    expect(canRemoveProteinForGood(inUse, 'pork')).toBe(false)
    expect(apply(inUse, removeProteinForGood('pork'))).toBe(inUse)

    const recipeRemoved = apply(inUse, removeRecipe('ribs'))
    expect(canRemoveProteinForGood(recipeRemoved, 'pork')).toBe(true)
  })

  test('recipes lose it from their other proteins', () => {
    const withRecipes = apply(
      apply(removed, saveRecipe('stew', recipe('beef', ['pork', 'tofu'])), 3),
      saveRecipe('curry', recipe('chicken', ['tofu'])),
      4,
    )
    const after = apply(withRecipes, removeProteinForGood('pork'), 9)
    expect(after.recipes.stew).toMatchObject({ otherProteinIds: ['tofu'], updatedAt: 9 })
    expect(after.recipes.curry).toBe(withRecipes.recipes.curry)
  })

  test('nothing brings it back: not restoring, not renaming, not removing', () => {
    expect(apply(gone, restoreProtein('pork'))).toBe(gone)
    expect(apply(gone, renameProtein('pork', 'Ham'))).toBe(gone)
    expect(apply(gone, removeProtein('pork'))).toBe(gone)
  })

  test('adding the name again makes a new protein and leaves the marker alone', () => {
    const again = command(gone, addProtein('Pork'), 'pork-2')
    expect(again.proteins.pork).toBe(gone.proteins.pork)
    expect(again.proteins['pork-2']).toEqual({
      id: 'pork-2',
      updatedAt: 11,
      deleted: false,
      name: 'Pork',
    })
    expect(names(again)).toContain('Pork')
  })

  test('removedProteins lists what can still come back, A to Z', () => {
    const two = apply(removed, removeProtein('beef'))
    expect(removedProteins(two).map((protein) => protein.name)).toEqual(['Beef', 'Pork'])
    expect(removedProteins(gone)).toEqual([])
  })
})
