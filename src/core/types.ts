import * as v from 'valibot'

export const APP_ID = 'dinner-plan'
/**
 * Raise this with every change to the shapes below, and add a step that upgrades older files.
 * The shapes take no field they do not know, so an older version refuses a newer file instead
 * of saving its rows back without the new fields.
 */
export const SCHEMA_VERSION = 3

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

/**
 * Set on a row that was removed for good. Such a row is only a marker that keeps the thing gone
 * on every device: it is always `deleted`, nothing brings it back, and it wins every merge.
 */
const gone = v.optional(v.literal(true))

export const ProteinSchema = v.strictObject({ ...row, name: text, gone })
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
  /** The cook's own notes. Left out when there are none. */
  notes: v.optional(text),
  /** A recipe gone for good keeps its name, main protein and photo id; the rest is emptied. */
  gone,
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
  /** A plan gone for good has no groups left. */
  gone,
})
export type Plan = v.InferOutput<typeof PlanSchema>

export const OutcomeSchema = v.variant('kind', [
  /** `insteadOf`: the recipe that was planned, when something else was cooked in its place. */
  v.strictObject({ kind: v.literal('cooked'), on: isoDate, insteadOf: v.optional(id) }),
  /** The dish was dropped because leftovers of `fromRecipeId` were eaten instead. */
  v.strictObject({ kind: v.literal('leftovers'), on: isoDate, fromRecipeId: id }),
  /** The dish was dropped for a meal out, a takeout or a skipped night. `what`: what was eaten. */
  v.strictObject({ kind: v.literal('ateOut'), on: isoDate, what: v.nullable(text) }),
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

/**
 * A ticked line of a plan's grocery list. The line is ticked while the row is not deleted:
 * as bought, or with `atHome` as something that is in the house already.
 */
export const GroceryTickSchema = v.strictObject({
  ...row,
  planId: id,
  key: text,
  atHome: v.optional(v.literal(true)),
})
export type GroceryTick = v.InferOutput<typeof GroceryTickSchema>

/** Something the user put on a plan's grocery list by hand. */
export const GroceryItemSchema = v.strictObject({
  ...row,
  planId: id,
  name: text,
  ticked: v.boolean(),
})
export type GroceryItem = v.InferOutput<typeof GroceryItemSchema>

/**
 * What the user told the app about an ingredient, for every plan's grocery list. Its id is the
 * ingredient's grocery key, so one ingredient is one row everywhere. The row is deleted when
 * nothing is set any more.
 */
export const GroceryHabitSchema = v.strictObject({
  ...row,
  /** The ingredient as the user sees it. */
  name: text,
  /** True for something that is usually in the house: it starts under "Have at home". */
  usuallyAtHome: v.boolean(),
  /** The shop it is usually bought at, or null for anywhere. */
  shop: v.nullable(text),
})
export type GroceryHabit = v.InferOutput<typeof GroceryHabitSchema>

export const FeelingSchema = v.picklist(['good', 'so-so', 'bad'])
export type Feeling = v.InferOutput<typeof FeelingSchema>

/** What the user wrote down about one day. Its id is the day, so a day is one row everywhere. */
export const DaySchema = v.strictObject({
  ...row,
  id: isoDate,
  feeling: v.nullable(FeelingSchema),
  stomachAche: v.boolean(),
  bloating: v.boolean(),
  note: v.nullable(text),
  /** What was eaten, in the user's words, for a day no plan has a dish for. */
  ate: v.nullable(text),
})
export type Day = v.InferOutput<typeof DaySchema>

/** Everything the app knows, as tables of rows keyed by id. */
export const DocSchema = v.strictObject({
  app: v.literal(APP_ID),
  schemaVersion: v.literal(SCHEMA_VERSION),
  proteins: v.record(id, ProteinSchema),
  recipes: v.record(id, RecipeSchema),
  plans: v.record(id, PlanSchema),
  dishes: v.record(id, DishSchema),
  groceryTicks: v.record(id, GroceryTickSchema),
  groceryItems: v.record(id, GroceryItemSchema),
  groceryHabits: v.record(id, GroceryHabitSchema),
  days: v.record(id, DaySchema),
})
export type Doc = v.InferOutput<typeof DocSchema>

export const TABLES = [
  'proteins',
  'recipes',
  'plans',
  'dishes',
  'groceryTicks',
  'groceryItems',
  'groceryHabits',
  'days',
] as const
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
