import { draftOf, type IngredientDraft, type RecipeDraft } from '../../core/recipes'
import type { Id } from '../../core/types'

/** An ingredient row of the form. The id tells the rows apart while they are added and removed. */
export interface IngredientRow extends IngredientDraft {
  id: Id
}

/** What the recipe form holds while the user is typing. `steps` holds the lines of the steps box. */
export interface FormDraft extends RecipeDraft {
  ingredients: IngredientRow[]
}

export function toRow(ingredient: IngredientDraft): IngredientRow {
  return { ...ingredient, id: crypto.randomUUID() }
}

/**
 * What the form starts with: the recipe as it is saved, a copy of another one, or an empty
 * recipe. `mainProteinId` is picked when the draft has no main protein of its own.
 */
export function startDraft(draft: RecipeDraft = draftOf(), mainProteinId: Id = ''): FormDraft {
  return {
    ...draft,
    mainProteinId: draft.mainProteinId || mainProteinId,
    ingredients: draft.ingredients.map(toRow),
  }
}

// What people type in front of a step: "1. ", "2) " or "Step 3: ".
const STEP_NUMBER = /^(?:step\s*)?\d+[.):](?:\s+|$)/i

/** The draft as it is checked and saved: the steps lose the numbering typed in front of them. */
export function withoutStepNumbers(draft: FormDraft): FormDraft {
  return { ...draft, steps: draft.steps.map((step) => step.trim().replace(STEP_NUMBER, '')) }
}

/** The draft as text, without what does not count as a change: row ids and rows left empty. */
function typed(draft: FormDraft): string {
  return JSON.stringify({
    ...draft,
    otherProteinIds: draft.otherProteinIds.toSorted(),
    ingredients: draft.ingredients
      .filter(({ amount, name }) => amount !== '' || name !== '')
      .map(({ amount, name }) => [amount, name]),
    steps: draft.steps.join('\n'),
  })
}

/** True when the form holds something that leaving it would lose. */
export function isChanged(start: FormDraft, now: FormDraft): boolean {
  return typed(start) !== typed(now)
}
