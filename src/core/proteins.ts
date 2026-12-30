import { PROTEIN_BANK, live, proteinId, putRow } from './doc'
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
function sameName(a: string, b: string): boolean {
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

/**
 * Adds a protein. A removed protein with the same name comes back instead of a second one
 * being made, and a name already in use changes nothing.
 */
export function addProtein(name: string): Command {
  return (doc, ctx) => {
    if (isBlank(name) || isProteinNameTaken(doc, name)) return doc
    const removed = Object.values(doc.proteins).find((protein) => sameName(protein.name, name))
    // The id comes from the name so the same protein added on two devices is one row.
    // A renamed protein may still hold that id; then the new protein gets a random one.
    const id = removed?.id ?? (doc.proteins[proteinId(name)] ? ctx.newId() : proteinId(name))
    return putRow(doc, 'proteins', { id, updatedAt: ctx.stamp, deleted: false, name: name.trim() })
  }
}

/** Changes a protein's name. Its id stays, so recipes and plans keep pointing at it. */
export function renameProtein(id: Id, name: string): Command {
  return (doc, ctx) => {
    const protein = doc.proteins[id]
    const typed = name.trim()
    if (protein === undefined || isBlank(typed) || typed === protein.name) return doc
    return putRow(doc, 'proteins', { ...protein, updatedAt: ctx.stamp, name: typed })
  }
}

function setRemoved(id: Id, deleted: boolean): Command {
  return (doc, ctx) => {
    const protein = doc.proteins[id]
    if (protein === undefined || protein.deleted === deleted) return doc
    return putRow(doc, 'proteins', { ...protein, updatedAt: ctx.stamp, deleted })
  }
}

/** Hides a protein from the choices. Recipes and plans that use it still show its name. */
export function removeProtein(id: Id): Command {
  return setRemoved(id, true)
}

export function restoreProtein(id: Id): Command {
  return setRemoved(id, false)
}
