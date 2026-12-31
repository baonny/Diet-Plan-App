import * as v from 'valibot'

export const APP_ID = 'dinner-plan'
/**
 * Raise this with every change to the shapes below, and add a step that upgrades older files.
 * The shapes take no field they do not know, so an older version refuses a newer file instead
 * of saving its rows back without the new fields.
 */
export const SCHEMA_VERSION = 1

export type Id = string
/** A calendar day in the user's own time zone, written "2027-01-04". Never a timestamp. */
export type IsoDate = string

const id = v.pipe(v.string(), v.minLength(1))
const text = v.pipe(v.string(), v.minLength(1))
const isoDate = v.pipe(v.string(), v.regex(/^\d{4}-\d{2}-\d{2}$/))

/**
 * Every saved thing is a row. `updatedAt` decides which copy wins when two devices merge.
 * `deleted` hides a row without removing it, so older rows that point at it keep working
 * and the removal reaches the other device.
 */
const row = {
  id,
  updatedAt: v.pipe(v.number(), v.integer(), v.minValue(0)),
  deleted: v.boolean(),
}

export const ProteinSchema = v.strictObject({ ...row, name: text })
export type Protein = v.InferOutput<typeof ProteinSchema>

export const IngredientSchema = v.strictObject({ name: text, amount: v.nullable(text) })
export type Ingredient = v.InferOutput<typeof IngredientSchema>

export const RecipeSchema = v.strictObject({
  ...row,
  name: text,
  mainProteinId: id,
  /** Shown as labels only. They never count when picking dishes. */
  otherProteinIds: v.array(id),
  ingredients: v.array(IngredientSchema),
  steps: v.array(text),
  link: v.nullable(text),
  photoId: v.nullable(id),
})
export type Recipe = v.InferOutput<typeof RecipeSchema>

export const GroupSchema = v.strictObject({
  id,
  /** One protein, or several for an either-or group. */
  proteinIds: v.pipe(v.array(id), v.minLength(1)),
  count: v.pipe(v.number(), v.integer(), v.minValue(1)),
})
export type Group = v.InferOutput<typeof GroupSchema>

export const PlanKindSchema = v.picklist(['week', 'month'])
export type PlanKind = v.InferOutput<typeof PlanKindSchema>

export const PlanSchema = v.strictObject({
  ...row,
  kind: PlanKindSchema,
  startDate: isoDate,
  groups: v.array(GroupSchema),
})
export type Plan = v.InferOutput<typeof PlanSchema>

export const OutcomeSchema = v.variant('kind', [
  v.strictObject({ kind: v.literal('cooked'), on: isoDate }),
  /** The dish was dropped because leftovers of `fromRecipeId` were eaten instead. */
  v.strictObject({ kind: v.literal('leftovers'), on: isoDate, fromRecipeId: id }),
])
export type Outcome = v.InferOutput<typeof OutcomeSchema>

export const DishSchema = v.strictObject({
  ...row,
  planId: id,
  recipeId: id,
  /** The protein group this dish fills, or null for a carried-over dish that fits no group. */
  groupId: v.nullable(id),
  /** null while the dish is still to cook. */
  outcome: v.nullable(OutcomeSchema),
  /** Where a carried-over dish came from, so it can go back there if its new plan is deleted. */
  carriedFrom: v.optional(v.strictObject({ planId: id, groupId: v.nullable(id) })),
})
export type Dish = v.InferOutput<typeof DishSchema>

/** A ticked line of a plan's grocery list. The line is ticked while the row is not deleted. */
export const GroceryTickSchema = v.strictObject({ ...row, planId: id, key: text })
export type GroceryTick = v.InferOutput<typeof GroceryTickSchema>

/** Everything the app knows, as tables of rows keyed by id. */
export const DocSchema = v.strictObject({
  app: v.literal(APP_ID),
  schemaVersion: v.literal(SCHEMA_VERSION),
  proteins: v.record(id, ProteinSchema),
  recipes: v.record(id, RecipeSchema),
  plans: v.record(id, PlanSchema),
  dishes: v.record(id, DishSchema),
  groceryTicks: v.record(id, GroceryTickSchema),
})
export type Doc = v.InferOutput<typeof DocSchema>

export const TABLES = ['proteins', 'recipes', 'plans', 'dishes', 'groceryTicks'] as const
export type TableName = (typeof TABLES)[number]
export type RowOf<T extends TableName> = Doc[T][Id]

/** What a change needs from the outside world, passed in so the rules stay pure. */
export interface Ctx {
  /** The stamp every row touched by this change gets. Newer than anything seen so far. */
  stamp: number
  today: IsoDate
  newId: () => Id
}

/** A change to the data: takes the current doc and returns the next one. Never mutates. */
export type Command = (doc: Doc, ctx: Ctx) => Doc
