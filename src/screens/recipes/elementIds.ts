import type { Id } from '../../core/types'

/*
 * The ids of controls that are given the keyboard focus from another part of their screen:
 * where the focus goes when the last row of a "removed" list is restored.
 */

export function recipeCardId(recipeId: Id): string {
  return `recipe-card-${recipeId}`
}

export function renameProteinId(proteinId: Id): string {
  return `rename-protein-${proteinId}`
}
