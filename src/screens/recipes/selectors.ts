import { byRecipeOrder, type RecipeOrder } from '../../core/dishes'
import { isGone, live, proteinId } from '../../core/doc'
import { currentPlan, uncookedDishes } from '../../core/plans'
import {
  activeProteins,
  byName,
  isProteinNameTaken,
  removedProteins,
  sameName,
} from '../../core/proteins'
import { matchesSearch, recipesByProtein, type ProteinRecipes } from '../../core/recipes'
import type { Dish, Doc, Id, IsoDate, Protein, Recipe } from '../../core/types'

/*
 * What the recipe and protein screens ask of the data that src/core has no function for yet.
 * Each one is a candidate to move there.
 */

/**
 * The recipe with this id, unless it was removed for good. The id comes from the address, so
 * it can be any text at all.
 */
export function findRecipe(doc: Doc, id: string | null | undefined): Recipe | undefined {
  if (id === null || id === undefined || !Object.hasOwn(doc.recipes, id)) return undefined
  const recipe = doc.recipes[id]
  return recipe === undefined || isGone(recipe) ? undefined : recipe
}

/** The recipes of a list that fit what is typed in the search box, in the order asked for. */
export function shownRecipes(
  doc: Doc,
  recipes: Recipe[],
  search: string,
  order: RecipeOrder,
): Recipe[] {
  return recipes
    .filter((recipe) => matchesSearch(recipe, search))
    .toSorted(byRecipeOrder(doc, order))
}

/**
 * The recipe list as it is shown: under each protein the recipes that fit the search, in the
 * order asked for. During a search, a protein with no recipe that fits is left out.
 */
export function recipeSections(doc: Doc, search: string, order: RecipeOrder): ProteinRecipes[] {
  const searching = search.trim() !== ''
  return recipesByProtein(doc)
    .map(({ protein, recipes }) => ({
      protein,
      recipes: shownRecipes(doc, recipes, search, order),
    }))
    .filter(({ recipes }) => !searching || recipes.length > 0)
}

/** The dishes of this recipe that wait to be cooked on the plan in use today. */
export function waitingDishes(doc: Doc, recipeId: Id, today: IsoDate): Dish[] {
  const plan = currentPlan(doc, today)
  if (plan === null) return []
  return uncookedDishes(doc, plan.id).filter((dish) => dish.recipeId === recipeId)
}

/** Recipes whose main protein is not in the data at all, so no protein's list shows them. */
export function recipesWithoutProtein(doc: Doc): Recipe[] {
  return live(doc.recipes)
    .filter((recipe) => doc.proteins[recipe.mainProteinId] === undefined)
    .toSorted(byName)
}

/**
 * The proteins a recipe's form offers: those in use, then the removed ones among `keptIds`.
 * A recipe keeps the proteins it was saved with when they are removed, so they stay on offer.
 */
export function proteinChoices(doc: Doc, keptIds: Id[]): Protein[] {
  const kept = removedProteins(doc).filter((protein) => keptIds.includes(protein.id))
  return [...activeProteins(doc), ...kept]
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
