import { MEASURES } from './amounts'
import { isGone, live, putRow } from './doc'
import { activeProteins, byName } from './proteins'
import type { Command, Doc, Id, Protein, Recipe } from './types'

/** The parts of a recipe the user edits, cleaned up and ready to save. */
export type RecipeInput = Omit<Recipe, 'id' | 'updatedAt' | 'deleted' | 'gone'>

export interface IngredientDraft {
  name: string
  amount: string
}

/** What the recipe form holds while the user is typing. */
export interface RecipeDraft {
  name: string
  /** Empty until one is chosen. */
  mainProteinId: Id
  otherProteinIds: Id[]
  ingredients: IngredientDraft[]
  steps: string[]
  link: string
  photoId: Id | null
  notes: string
}

/** What the form starts with: an empty recipe, or the saved one when it is being changed. */
export function draftOf(recipe?: Recipe): RecipeDraft {
  return {
    name: recipe?.name ?? '',
    mainProteinId: recipe?.mainProteinId ?? '',
    otherProteinIds: recipe?.otherProteinIds ?? [],
    ingredients: (recipe?.ingredients ?? []).map(({ name, amount }) => ({
      name,
      amount: amount ?? '',
    })),
    steps: recipe?.steps ?? [],
    link: recipe?.link ?? '',
    photoId: recipe?.photoId ?? null,
    notes: recipe?.notes ?? '',
  }
}

/** What the form starts with for "Make a copy": the recipe as it is, named "<name> (copy)". */
export function copyDraft(recipe: Recipe): RecipeDraft {
  return { ...draftOf(recipe), name: `${recipe.name} (copy)` }
}

/** One message per field that still needs fixing, saying how to fix it. */
export interface RecipeErrors {
  name?: string
  mainProteinId?: string
  link?: string
}

export type RecipeCheck = { ok: true; input: RecipeInput } | { ok: false; errors: RecipeErrors }

function isWebAddress(text: string): boolean {
  try {
    const { protocol } = new URL(text)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

/** Tidies what was typed into a recipe that can be saved, or says what to fix first. */
export function validateRecipe(doc: Doc, draft: RecipeDraft): RecipeCheck {
  const name = draft.name.trim()
  const link = draft.link.trim()
  const notes = draft.notes.trim()

  const errors: RecipeErrors = {}
  if (name === '') errors.name = 'Give the recipe a name.'
  if (doc.proteins[draft.mainProteinId] === undefined) {
    errors.mainProteinId = 'Choose the main protein.'
  }
  if (link !== '' && !isWebAddress(link)) {
    errors.link = 'Use a full web address that starts with https:// or http://, or leave it empty.'
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors }

  return {
    ok: true,
    input: {
      name,
      mainProteinId: draft.mainProteinId,
      otherProteinIds: [...new Set(draft.otherProteinIds)].filter(
        (id) => id !== draft.mainProteinId,
      ),
      ingredients: draft.ingredients
        .map((ingredient) => ({
          name: ingredient.name.trim(),
          amount: ingredient.amount.trim() || null,
        }))
        .filter((ingredient) => ingredient.name !== ''),
      steps: draft.steps.map((step) => step.trim()).filter((step) => step !== ''),
      link: link || null,
      photoId: draft.photoId,
      ...(notes !== '' && { notes }),
    },
  }
}

/**
 * Creates the recipe with this id, or updates it. A removed recipe stays removed, and one
 * that is gone for good stays gone.
 */
export function saveRecipe(id: Id, input: RecipeInput): Command {
  return (doc, ctx) => {
    const saved = doc.recipes[id]
    if (saved !== undefined && isGone(saved)) return doc
    return putRow(doc, 'recipes', {
      ...input,
      id,
      updatedAt: ctx.stamp,
      deleted: saved?.deleted ?? false,
    })
  }
}

function setRemoved(id: Id, deleted: boolean): Command {
  return (doc, ctx) => {
    const recipe = doc.recipes[id]
    if (recipe === undefined || isGone(recipe) || recipe.deleted === deleted) return doc
    return putRow(doc, 'recipes', { ...recipe, updatedAt: ctx.stamp, deleted })
  }
}

/** Hides a recipe from the choices. Plans that already hold it still show it. */
export function removeRecipe(id: Id): Command {
  return setRemoved(id, true)
}

export function restoreRecipe(id: Id): Command {
  return setRemoved(id, false)
}

/** The recipes that were removed and can still come back, A to Z. */
export function removedRecipes(doc: Doc): Recipe[] {
  return Object.values(doc.recipes)
    .filter((recipe) => recipe.deleted && !isGone(recipe))
    .toSorted(byName)
}

/**
 * Removes a removed recipe for good. This cannot be taken back. Its row stays as a marker that
 * keeps it gone on every device: the name and main protein stay, so plans that hold the recipe
 * can still show it and count it, and so does the photo's id, so the photo can be erased
 * (see photosToErase). Everything else is emptied.
 */
export function removeRecipeForGood(id: Id): Command {
  return (doc, ctx) => {
    const recipe = doc.recipes[id]
    if (recipe === undefined || !recipe.deleted || isGone(recipe)) return doc
    return putRow(doc, 'recipes', {
      id,
      updatedAt: ctx.stamp,
      deleted: true,
      gone: true,
      name: recipe.name,
      mainProteinId: recipe.mainProteinId,
      otherProteinIds: [],
      ingredients: [],
      steps: [],
      link: null,
      photoId: recipe.photoId,
    })
  }
}

function photoIds(recipes: Recipe[]): Id[] {
  return [...new Set(recipes.flatMap((recipe) => recipe.photoId ?? []))]
}

/** The photos the app still shows: those of every recipe that is not gone for good. */
export function photosInUse(doc: Doc): Id[] {
  return photoIds(Object.values(doc.recipes).filter((recipe) => !isGone(recipe)))
}

/**
 * The photos to erase from the device and from the synced copy: those of recipes gone for
 * good, unless another recipe (a copy, say) still shows the same photo.
 */
export function photosToErase(doc: Doc): Id[] {
  const inUse = photosInUse(doc)
  return photoIds(Object.values(doc.recipes).filter(isGone)).filter((id) => !inUse.includes(id))
}

/** Text as it is searched: no capitals and no accents, so "jalapeno" finds "Jalapeño". */
function plain(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
}

/**
 * True when the recipe fits what was typed in the search box: every word typed is found in
 * its name or in the name of one of its ingredients. An empty search fits every recipe.
 */
export function matchesSearch(recipe: Recipe, search: string): boolean {
  const texts = [recipe.name, ...recipe.ingredients.map(({ name }) => name)].map(plain)
  return plain(search)
    .split(/\s+/)
    .filter((word) => word !== '')
    .every((word) => texts.some((text) => text.includes(word)))
}

/** A protein with the recipes that have it as their main protein. */
export interface ProteinRecipes {
  protein: Protein
  recipes: Recipe[]
}

/**
 * The recipe list: every protein in use, A to Z, each with its recipes A to Z.
 * Removed proteins that still have recipes come last, so those recipes stay reachable.
 */
export function recipesByProtein(doc: Doc): ProteinRecipes[] {
  const recipes = live(doc.recipes).toSorted(byName)
  const withRecipes = (protein: Protein): ProteinRecipes => ({
    protein,
    recipes: recipes.filter((recipe) => recipe.mainProteinId === protein.id),
  })
  const removed = Object.values(doc.proteins)
    .filter((protein) => protein.deleted)
    .toSorted(byName)
    .map(withRecipes)
    .filter((section) => section.recipes.length > 0)
  return [...activeProteins(doc).map(withRecipes), ...removed]
}

// What a list puts in front of a line: a dash, "* ", "• ", a tick box, "1. " or "1) ".
const LIST_MARKER = /^(?:[-–—*•▢☐□]|\d+[.)])\s+/u

// The only units an amount may end with. Any other word stays part of the name.
const UNITS = MEASURES.map(({ pattern }) => pattern).join('|')
// 1/2, or a one-character fraction: ¼ ½ ¾ and the rarer ones such as ⅓ and ⅛.
const FRACTION = String.raw`(?:\d+/\d+|[¼-¾⅐-⅞])`
// 2, 1.5, a fraction, or a whole number with a fraction: 1 1/2, 1½.
const NUMBER = String.raw`(?:${FRACTION}|\d+(?:[.,]\d+)?(?:\s*${FRACTION})?)`
// One number, or a range such as 2-3.
const QUANTITY = String.raw`${NUMBER}(?:\s*[-–]\s*${NUMBER})?`
// A unit may be shortened with a full stop: "1 lb. butter".
const AMOUNT_THEN_NAME = new RegExp(
  String.raw`^(${QUANTITY}(?:\s*(?:${UNITS})\.?)?)\s+(\S.*)$`,
  'iu',
)

function toIngredient(line: string): IngredientDraft {
  const [, amount, name] = AMOUNT_THEN_NAME.exec(line) ?? []
  return amount === undefined || name === undefined ? { name: line, amount: '' } : { name, amount }
}

/**
 * Turns a pasted list into ingredient rows, one per line. A line that starts with a quantity
 * is split into amount and name; any other line is kept whole as the name, with no guessing.
 * A line with no letter or number in it is left out.
 */
export function parseIngredientLines(text: string): IngredientDraft[] {
  return text
    .split('\n')
    .map((line) => line.trim().replace(LIST_MARKER, ''))
    .filter((line) => /[\p{L}\p{N}]/u.test(line))
    .map(toIngredient)
}
