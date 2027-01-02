import * as v from 'valibot'
import {
  APP_ID,
  DocSchema,
  SCHEMA_VERSION,
  type Dish,
  type Doc,
  type Id,
  type Protein,
  type RowOf,
  type TableName,
} from './types'

export const STARTER_PROTEINS = ['Beef', 'Pork', 'Chicken', 'Fish', 'Tofu']

/** Ready-made suggestions offered when adding a protein. */
export const PROTEIN_BANK = [
  'Eggs',
  'Lamb',
  'Turkey',
  'Duck',
  'Shrimp',
  'Shellfish',
  'Squid',
  'Crab',
  'Beans & lentils',
  'Tempeh',
  'Mushrooms',
  'Paneer / cheese',
]

/**
 * A protein's id comes from its name, so "Eggs" added on the phone and on the Mac
 * is one protein after a sync instead of two.
 */
export function proteinId(name: string): Id {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
}

export function emptyDoc(): Doc {
  const proteins: Record<Id, Protein> = {}
  for (const name of STARTER_PROTEINS) {
    // Stamp 0 is the same on every device and loses to any real change.
    proteins[proteinId(name)] = { id: proteinId(name), updatedAt: 0, deleted: false, name }
  }
  return {
    app: APP_ID,
    schemaVersion: SCHEMA_VERSION,
    proteins,
    recipes: {},
    plans: {},
    dishes: {},
    groceryTicks: {},
    groceryItems: {},
    groceryHabits: {},
    days: {},
  }
}

/** Returns a copy of the doc with one row added or replaced. */
export function putRow<T extends TableName>(doc: Doc, table: T, row: RowOf<T>): Doc {
  return { ...doc, [table]: { ...doc[table], [row.id]: row } }
}

/** The rows that have not been removed. */
export function live<T extends { deleted: boolean }>(rows: Record<Id, T>): T[] {
  return Object.values(rows).filter((row) => !row.deleted)
}

/** True for a row that was removed for good: a marker that only keeps the thing gone. */
export function isGone(row: { gone?: true }): boolean {
  return row.gone === true
}

/** The dishes of a plan that have not been removed, cooked or not. */
export function planDishes(doc: Doc, planId: Id): Dish[] {
  return live(doc.dishes).filter((dish) => dish.planId === planId)
}

export type ParseResult =
  | { ok: true; doc: Doc }
  /** `newer`: written by a later version of the app, so this version must not touch it. */
  | { ok: false; reason: 'not-ours' | 'newer' | 'invalid' }

/**
 * A file written by version 1, brought up to version 2. Version 2 added two tables, which start
 * empty, and fields that a row may leave out, so the rows themselves stay as they are.
 */
function fromVersion1(file: object): object {
  return { groceryItems: {}, days: {}, ...file, schemaVersion: 2 }
}

/** Version 3 added one table, which starts empty. */
function fromVersion2(file: object): object {
  return { groceryHabits: {}, ...file, schemaVersion: 3 }
}

/** Each step brings a file one version further, up to this one. */
const upgrades: Record<number, (file: object) => object> = { 1: fromVersion1, 2: fromVersion2 }

/**
 * Checks data that comes from outside the app (the synced file, or what an older version
 * saved on this device) before anything trusts it, and brings an older file up to date.
 */
export function parseDoc(input: unknown): ParseResult {
  if (typeof input !== 'object' || input === null) return { ok: false, reason: 'not-ours' }
  const { app, schemaVersion } = input as { app?: unknown; schemaVersion?: unknown }
  if (app !== APP_ID || typeof schemaVersion !== 'number') return { ok: false, reason: 'not-ours' }
  if (schemaVersion > SCHEMA_VERSION) return { ok: false, reason: 'newer' }
  let file: object = input
  for (let version = schemaVersion; version < SCHEMA_VERSION; version += 1) {
    const upgrade = upgrades[version]
    if (upgrade === undefined) return { ok: false, reason: 'invalid' }
    file = upgrade(file)
  }
  const parsed = v.safeParse(DocSchema, file)
  return parsed.success ? { ok: true, doc: parsed.output } : { ok: false, reason: 'invalid' }
}
