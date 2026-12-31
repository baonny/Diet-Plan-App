import { live, proteinId } from '../../core/doc'
import { activeProteins, byName, isProteinNameTaken } from '../../core/proteins'
import type { Doc, Id, Protein, Recipe } from '../../core/types'

/*
 * What the recipe and protein screens ask of the data that src/core has no function for yet.
 * Each one is a candidate to move there.
 */

/** The recipe with this id. The id comes from the address, so it can be any text at all. */
export function findRecipe(doc: Doc, id: string | undefined): Recipe | undefined {
  return id !== undefined && Object.hasOwn(doc.recipes, id) ? doc.recipes[id] : undefined
}

/** The recipes that were removed, A to Z. */
export function removedRecipes(doc: Doc): Recipe[] {
  return Object.values(doc.recipes)
    .filter((recipe) => recipe.deleted)
    .toSorted(byName)
}

/** Recipes whose main protein is not in the data at all, so no protein's list shows them. */
export function recipesWithoutProtein(doc: Doc): Recipe[] {
  return live(doc.recipes)
    .filter((recipe) => doc.proteins[recipe.mainProteinId] === undefined)
    .toSorted(byName)
}

/** The proteins that were removed, A to Z. */
export function removedProteins(doc: Doc): Protein[] {
  return Object.values(doc.proteins)
    .filter((protein) => protein.deleted)
    .toSorted(byName)
}

// The test src/core/proteins.ts uses to tell whether two names are the same protein.
function sameName(a: string, b: string): boolean {
  return proteinId(a) === proteinId(b)
}

/** What to fix in a protein name that was typed, or undefined when it can be used. */
export function proteinNameError(doc: Doc, name: string, exceptId?: Id): string | undefined {
  // No letter or number: there is nothing to make a protein from.
  if (proteinId(name) === '') return 'Type a name.'
  if (!isProteinNameTaken(doc, name, exceptId)) return undefined
  const taken = activeProteins(doc).find(
    (protein) => protein.id !== exceptId && sameName(protein.name, name),
  )
  return `You already have ${taken?.name ?? name.trim()}.`
}

/** True when adding this name brings a removed protein back instead of making a new one. */
export function bringsProteinBack(doc: Doc, name: string): boolean {
  return removedProteins(doc).some((protein) => sameName(protein.name, name))
}

/** The site a recipe's link leads to, such as "youtube.com", or null when it is no web address. */
export function linkHost(link: string): string | null {
  try {
    const { protocol, hostname } = new URL(link)
    if (protocol !== 'http:' && protocol !== 'https:') return null
    return hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}
