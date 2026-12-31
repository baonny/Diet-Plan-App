import type { Id } from '../../core/types'

/*
 * The ids of what is given the keyboard focus from another part of its screen: where the focus
 * goes when the last row of a "removed" list is restored, and where a jump button leads.
 */

export function recipeCardId(recipeId: Id): string {
  return `recipe-card-${recipeId}`
}

export function renameProteinId(proteinId: Id): string {
  return `rename-protein-${proteinId}`
}

export function proteinSectionId(proteinId: Id): string {
  return `protein-section-${proteinId}`
}
