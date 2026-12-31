import { PROTEIN_BANK, isGone, live, proteinId, putRow } from './doc'
import type { Command, Doc, Id, Protein } from './types'

/** Sorts things with a name from A to Z. Capitals do not come first: they only settle a tie. */
export function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name)
}

/** The proteins the user can choose from, A to Z. */
export function activeProteins(doc: Doc): Protein[] {
  return live(doc.proteins).toSorted(byName)
}

/** A protein's name, also after it was removed, so older recipes and plans can still show it. */
export function proteinName(doc: Doc, id: Id): string {
  return doc.proteins[id]?.name ?? 'Unknown'
}

/** The ready-made names that are not in use right now. */
export function suggestedProteins(doc: Doc): string[] {
  return PROTEIN_BANK.filter((name) => !isProteinNameTaken(doc, name))
}

/** Two names are the same protein when they differ only in capitals, spaces or punctuation. */
export function sameName(a: string, b: string): boolean {
  return proteinId(a) === proteinId(b)
}

/** True when a protein in use (other than `exceptId`) already goes by this name. */
export function isProteinNameTaken(doc: Doc, name: string, exceptId?: Id): boolean {
  return live(doc.proteins).some(
    (protein) => protein.id !== exceptId && sameName(protein.name, name),
  )
}

/** True for a name with no letter or number in it: there is nothing to make an id from. */
function isBlank(name: string): boolean {
  return proteinId(name) === ''
}

// The check that data read back goes through drops rows under these ids (see parseDoc).
const DROPPED_IDS = ['prototype', 'constructor']

/**
 * Adds a protein. A removed protein with the same name comes back instead of a second one
 * being made, and a name already in use changes nothing.
 */
export function addProtein(name: string): Command {
  return (doc, ctx) => {
    if (isBlank(name) || isProteinNameTaken(doc, name)) return doc
    const removed = Object.values(doc.proteins).find(
      (protein) => !isGone(protein) && sameName(protein.name, name),
    )
    // The id comes from the name so the same protein added on two devices is one row.
    // A renamed protein may still hold that id; then the new protein gets a random one.
    const fromName = proteinId(name)
    const usable = !Object.hasOwn(doc.proteins, fromName) && !DROPPED_IDS.includes(fromName)
    const id = removed?.id ?? (usable ? fromName : ctx.newId())
    return putRow(doc, 'proteins', { id, updatedAt: ctx.stamp, deleted: false, name: name.trim() })
  }
}

/**
 * Changes a protein's name. Its id stays, so recipes and plans keep pointing at it.
 * A name another protein in use already has changes nothing.
 */
export function renameProtein(id: Id, name: string): Command {
  return (doc, ctx) => {
    const protein = doc.proteins[id]
    const typed = name.trim()
    if (protein === undefined || isGone(protein)) return doc
    if (isBlank(typed) || typed === protein.name) return doc
    if (isProteinNameTaken(doc, typed, id)) return doc
    return putRow(doc, 'proteins', { ...protein, updatedAt: ctx.stamp, name: typed })
  }
}

function setRemoved(id: Id, deleted: boolean): Command {
  return (doc, ctx) => {
    const protein = doc.proteins[id]
    if (protein === undefined || isGone(protein) || protein.deleted === deleted) return doc
    if (!deleted && isProteinNameTaken(doc, protein.name, id)) return doc
    return putRow(doc, 'proteins', { ...protein, updatedAt: ctx.stamp, deleted })
  }
}

/** Hides a protein from the choices. Recipes and plans that use it still show its name. */
export function removeProtein(id: Id): Command {
  return setRemoved(id, true)
}

/** Brings a removed protein back, unless another protein took its name meanwhile. */
export function restoreProtein(id: Id): Command {
  return setRemoved(id, false)
}

/** The proteins that were removed and can still come back, A to Z. */
export function removedProteins(doc: Doc): Protein[] {
  return Object.values(doc.proteins)
    .filter((protein) => protein.deleted && !isGone(protein))
    .toSorted(byName)
}

/**
 * A removed protein can go for good while no recipe in use has it as its main protein:
 * such a recipe would be left under a protein that can never be chosen again.
 */
export function canRemoveProteinForGood(doc: Doc, id: Id): boolean {
  const protein = doc.proteins[id]
  if (protein === undefined || !protein.deleted || isGone(protein)) return false
  return live(doc.recipes).every((recipe) => recipe.mainProteinId !== id)
}

/**
 * Removes a removed protein for good. This cannot be taken back. Its row stays as a marker
 * that keeps it gone on every device, with the name, so older plans can still show it.
 * Recipes lose it from their other proteins.
 */
export function removeProteinForGood(id: Id): Command {
  return (doc, ctx) => {
    const protein = doc.proteins[id]
    if (protein === undefined || !canRemoveProteinForGood(doc, id)) return doc
    const marked = putRow(doc, 'proteins', { ...protein, updatedAt: ctx.stamp, gone: true })
    return Object.values(doc.recipes)
      .filter((recipe) => recipe.otherProteinIds.includes(id))
      .reduce(
        (next, recipe) =>
          putRow(next, 'recipes', {
            ...recipe,
            otherProteinIds: recipe.otherProteinIds.filter((other) => other !== id),
            updatedAt: ctx.stamp,
          }),
        marked,
      )
  }
}
