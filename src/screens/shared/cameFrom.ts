import { useLocation } from 'react-router'
import type { Id } from '../../core/types'

/*
 * A recipe's page can be opened from many screens, and its Back leads to the one it was opened
 * from. That screen's address travels along in the recipe's own address, as "?from=…".
 */

/** The screens a recipe can be opened from, each with the name its Back button says. */
const SCREENS: [RegExp, string][] = [
  [/^\/$/, 'Plan'],
  [/^\/plans$/, 'Plans'],
  [/^\/plans\/[^/]+$/, 'Plan'],
  [/^\/plans\/[^/]+\/pick$/, 'Choose your food'],
  [/^\/(plans\/[^/]+\/)?groceries$/, 'Groceries'],
  [/^\/diary$/, 'Diary'],
  [/^\/recipes$/, 'Recipes'],
]

const RECIPES = { to: '/recipes', label: 'Recipes' }

/**
 * Where Back on a recipe leads: the screen named in its address, or the recipe list when
 * none is named. Anything that is not one of the app's screens also leads to the recipe list.
 */
export function backFrom(from: string | null): { to: string; label: string } {
  if (from === null) return RECIPES
  const path = from.split('?')[0] ?? ''
  const screen = SCREENS.find(([address]) => address.test(path))
  return screen === undefined ? RECIPES : { to: from, label: screen[1] }
}

function withFrom(path: string, from: string | null): string {
  // The recipe list is where Back leads anyway.
  return from === null || from === RECIPES.to ? path : `${path}?${new URLSearchParams({ from })}`
}

/** The address of a recipe's page that remembers `from`, the screen it was opened from. */
export function recipePath(recipeId: Id, from: string | null): string {
  return withFrom(`/recipes/${recipeId}`, from)
}

/** The address of a recipe's form, which hands `from` back to the recipe's page. */
export function recipeEditPath(recipeId: Id, from: string | null): string {
  return withFrom(`/recipes/${recipeId}/edit`, from)
}

/**
 * Returns `recipePath(recipeId)`: the address of a recipe's page, for a link on this screen.
 * Back on that page then returns here.
 */
export function useRecipePath(): (recipeId: Id) => string {
  const { pathname, search } = useLocation()
  return (recipeId) => recipePath(recipeId, pathname + search)
}
