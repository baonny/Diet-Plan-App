import * as v from 'valibot'
import { addDays, daysBetween, isDay } from './dates'
import { live, putRow } from './doc'
import { DaySchema, type Command, type Day, type Doc, type Id, type IsoDate } from './types'

/** What the user can write down about a day. */
export type DayNotes = Omit<Day, 'id' | 'updatedAt' | 'deleted'>

const NOTHING_NOTED: DayNotes = {
  feeling: null,
  stomachAche: false,
  bloating: false,
  note: null,
  ate: null,
}

/** What is written down about a day. A day nobody wrote about has nothing noted. */
export function dayNotes(doc: Doc, date: IsoDate): DayNotes {
  const day = doc.days[date]
  if (day === undefined || day.deleted) return NOTHING_NOTED
  const { feeling, stomachAche, bloating, note, ate } = day
  return { feeling, stomachAche, bloating, note, ate }
}

function sameNotes(a: DayNotes, b: DayNotes): boolean {
  return (Object.keys(NOTHING_NOTED) as (keyof DayNotes)[]).every((key) => a[key] === b[key])
}

/**
 * Writes down something about a day: how it felt, a stomach ache, bloating, a note, or what
 * was eaten. Only what is given changes. Text is tidied, and empty text clears it. A day that
 * has not come yet cannot be written about.
 */
export function updateDay(date: IsoDate, change: Partial<DayNotes>): Command {
  return (doc, ctx) => {
    if (!isDay(date) || date > ctx.today) return doc
    const before = dayNotes(doc, date)
    const typed = { ...before, ...change }
    const notes = { ...typed, note: typed.note?.trim() || null, ate: typed.ate?.trim() || null }
    // A day with nothing left on it is a removed row, so it no longer counts as written about.
    const deleted = sameNotes(notes, NOTHING_NOTED)
    const day: Day = { ...notes, id: date, updatedAt: ctx.stamp, deleted }
    // Sync stops for good on data it cannot read back, so such a day must never get in.
    return sameNotes(notes, before) || !v.is(DaySchema, day) ? doc : putRow(doc, 'days', day)
  }
}

/** True for a day to look into: it felt bad, or came with a stomach ache or bloating. */
export function isBadDay({ feeling, stomachAche, bloating }: DayNotes): boolean {
  return feeling === 'bad' || stomachAche || bloating
}

/** One dinner the plans know of: a dish that was ticked off on that day. */
export type Meal =
  /** `dishId` is the dish to pass to setOutcomeDay when the day is wrong. */
  | { kind: 'cooked'; dishId: Id; recipeId: Id; name: string }
  /** Leftovers of the named recipe. */
  | { kind: 'leftovers'; dishId: Id; recipeId: Id; name: string }
  | { kind: 'ateOut'; dishId: Id; what: string | null }

/** A meal in words: "Stew", "Leftovers of Stew", "Ate out: sushi" or "Ate out or takeout". */
export function mealLabel(meal: Meal): string {
  if (meal.kind === 'cooked') return meal.name
  if (meal.kind === 'leftovers') return `Leftovers of ${meal.name}`
  return meal.what === null ? 'Ate out or takeout' : `Ate out: ${meal.what}`
}

/**
 * The dinners the plans know of, by the day they were eaten, in the order they were ticked.
 * Only dishes that are still in a plan count, and only plans that have not been removed.
 */
function mealsByDay(doc: Doc): Map<IsoDate, Meal[]> {
  const name = (recipeId: Id) => doc.recipes[recipeId]?.name ?? 'Unknown'
  const meals = new Map<IsoDate, Meal[]>()
  const done = live(doc.dishes).toSorted((a, b) => a.updatedAt - b.updatedAt)
  for (const { id: dishId, planId, recipeId, outcome } of done) {
    if (outcome === null || doc.plans[planId]?.deleted !== false) continue
    const meal: Meal =
      outcome.kind === 'cooked'
        ? { kind: 'cooked', dishId, recipeId, name: name(recipeId) }
        : outcome.kind === 'leftovers'
          ? {
              kind: 'leftovers',
              dishId,
              recipeId: outcome.fromRecipeId,
              name: name(outcome.fromRecipeId),
            }
          : { kind: 'ateOut', dishId, what: outcome.what }
    meals.set(outcome.on, [...(meals.get(outcome.on) ?? []), meal])
  }
  return meals
}

/** One day of the diary. */
export interface DiaryDay {
  date: IsoDate
  /** The dinners ticked off on the plans for this day. Usually one, sometimes none or two. */
  meals: Meal[]
  /** How the day felt and what the user wrote, with `ate`: what was eaten, in their words. */
  notes: DayNotes
}

/** Everything eaten on a day, in words: the meals from the plans, then the user's own line. */
export function eatenWords({ meals, notes }: DiaryDay): string[] {
  return [...meals.map(mealLabel), ...(notes.ate === null ? [] : [notes.ate])]
}

function diaryDay(doc: Doc, meals: Map<IsoDate, Meal[]>, date: IsoDate): DiaryDay {
  return { date, meals: meals.get(date) ?? [], notes: dayNotes(doc, date) }
}

/**
 * The diary: one entry for every day from `from` to `to`, latest first, also for days with
 * nothing written, so they can be filled in.
 */
export function diary(doc: Doc, from: IsoDate, to: IsoDate): DiaryDay[] {
  const meals = mealsByDay(doc)
  const days = Math.max(daysBetween(from, to) + 1, 0)
  return Array.from({ length: days }, (_, back) => diaryDay(doc, meals, addDays(to, -back)))
}

/** The first day the diary knows anything about, or null while it is empty. */
export function firstDiaryDay(doc: Doc): IsoDate | null {
  const written = live(doc.days).map((day) => day.id)
  // Days are written year-month-day, so the earliest day is also the first text.
  return [...mealsByDay(doc).keys(), ...written].toSorted()[0] ?? null
}

/** A day that felt bad, with the day before it: what was eaten on either may be the cause. */
export interface BadDay {
  day: DiaryDay
  dayBefore: DiaryDay
}

/** "Days I felt bad": every such day, latest first, with what was eaten then and the day before. */
export function badDays(doc: Doc): BadDay[] {
  const meals = mealsByDay(doc)
  return live(doc.days)
    .filter(isBadDay)
    .map((day) => day.id)
    .toSorted()
    .toReversed()
    .map((date) => ({
      day: diaryDay(doc, meals, date),
      dayBefore: diaryDay(doc, meals, addDays(date, -1)),
    }))
}

/**
 * How a recipe sat: on how many days it was eaten (cooked, or as leftovers), and how many of
 * those were bad days. For "You felt bad on 2 of the 5 days you ate this".
 */
export function recipeFeeling(doc: Doc, recipeId: Id): { days: number; badDays: number } {
  const eatenOn = [...mealsByDay(doc)]
    .filter(([, meals]) =>
      meals.some((meal) => meal.kind !== 'ateOut' && meal.recipeId === recipeId),
    )
    .map(([date]) => date)
  return {
    days: eatenOn.length,
    badDays: eatenOn.filter((date) => isBadDay(dayNotes(doc, date))).length,
  }
}
