import { describe, expect, test } from 'vitest'
import {
  badDays,
  dayNotes,
  diary,
  eatenWords,
  firstDiaryDay,
  isBadDay,
  mealLabel,
  recipeFeeling,
  updateDay,
  type DayNotes,
} from './diary'
import { emptyDoc, parseDoc, putRow } from './doc'
import type { Command, Dish, Doc, Outcome, Plan, Recipe } from './types'

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

const TODAY = '2027-01-10'

/** Every doc in these tests is frozen, so a function that changed its input would throw. */
function apply(doc: Doc, command: Command, stamp = 5): Doc {
  return deepFreeze(command(deepFreeze(doc), { stamp, today: TODAY, newId: () => 'unused' }))
}

function recipe(id: string, name: string, more: Partial<Recipe> = {}): Recipe {
  return {
    id,
    updatedAt: 1,
    deleted: false,
    name,
    mainProteinId: 'beef',
    otherProteinIds: [],
    ingredients: [],
    steps: [],
    link: null,
    photoId: null,
    ...more,
  }
}

function plan(id: string, more: Partial<Plan> = {}): Plan {
  return {
    id,
    updatedAt: 1,
    deleted: false,
    kind: 'week',
    startDate: '2027-01-04',
    groups: [],
    ...more,
  }
}

let stamp = 1
/** A dish of the week plan. Each one is ticked a little later than the one before. */
function dish(
  id: string,
  recipeId: string,
  outcome: Outcome | null,
  more: Partial<Dish> = {},
): Dish {
  stamp += 1
  return {
    id,
    updatedAt: stamp,
    deleted: false,
    planId: 'week',
    recipeId,
    groupId: null,
    outcome,
    ...more,
  }
}

const cooked = (on: string): Outcome => ({ kind: 'cooked', on })
const leftovers = (on: string, fromRecipeId: string): Outcome => ({
  kind: 'leftovers',
  on,
  fromRecipeId,
})
const out = (on: string, what: string | null): Outcome => ({ kind: 'ateOut', on, what })

function docWith(dishes: Dish[], notes: Record<string, Partial<DayNotes>> = {}): Doc {
  let doc = emptyDoc()
  for (const row of [recipe('stew', 'Stew'), recipe('curry', 'Curry'), recipe('tacos', 'Tacos')]) {
    doc = putRow(doc, 'recipes', row)
  }
  doc = putRow(doc, 'plans', plan('week'))
  doc = putRow(doc, 'plans', plan('removed', { deleted: true }))
  for (const row of dishes) doc = putRow(doc, 'dishes', row)
  for (const [date, change] of Object.entries(notes))
    doc = updateDay(date, change)(doc, { stamp: 3, today: TODAY, newId: () => 'unused' })
  return deepFreeze(doc)
}

const NOTHING: DayNotes = {
  feeling: null,
  stomachAche: false,
  bloating: false,
  note: null,
  ate: null,
}

describe('updateDay and dayNotes', () => {
  const start = deepFreeze(emptyDoc())

  test('a day nobody wrote about has nothing noted', () => {
    expect(dayNotes(start, '2027-01-05')).toEqual(NOTHING)
  })

  test('saves how the day felt under the day itself, so a day is one row', () => {
    const doc = apply(start, updateDay('2027-01-05', { feeling: 'bad' }), 7)
    expect(doc.days).toEqual({
      '2027-01-05': { id: '2027-01-05', updatedAt: 7, deleted: false, ...NOTHING, feeling: 'bad' },
    })
    expect(parseDoc(JSON.parse(JSON.stringify(doc)))).toEqual({ ok: true, doc })
  })

  test('changes only what it is given', () => {
    const felt = apply(start, updateDay('2027-01-05', { feeling: 'so-so', bloating: true }))
    const noted = apply(felt, updateDay('2027-01-05', { note: 'Too much chilli' }), 8)
    expect(dayNotes(noted, '2027-01-05')).toEqual({
      ...NOTHING,
      feeling: 'so-so',
      bloating: true,
      note: 'Too much chilli',
    })
    const better = apply(noted, updateDay('2027-01-05', { feeling: null, stomachAche: true }), 9)
    expect(dayNotes(better, '2027-01-05')).toMatchObject({
      feeling: null,
      stomachAche: true,
      bloating: true,
    })
  })

  test('tidies text, and empty text clears it', () => {
    const doc = apply(start, updateDay('2027-01-05', { note: '  Felt fine ', ate: ' Pizza  ' }))
    expect(dayNotes(doc, '2027-01-05')).toMatchObject({ note: 'Felt fine', ate: 'Pizza' })
    const cleared = apply(doc, updateDay('2027-01-05', { note: '   ' }), 8)
    expect(dayNotes(cleared, '2027-01-05')).toMatchObject({ note: null, ate: 'Pizza' })
  })

  test('nothing changes when the day already says so', () => {
    expect(apply(start, updateDay('2027-01-05', { feeling: null, note: ' ' }))).toBe(start)
    const doc = apply(start, updateDay('2027-01-05', { feeling: 'good' }))
    expect(apply(doc, updateDay('2027-01-05', { feeling: 'good' }))).toBe(doc)
    expect(apply(doc, updateDay('2027-01-05', {}))).toBe(doc)
  })

  test('a day with everything cleared no longer counts as written about, and can be written again', () => {
    const doc = apply(start, updateDay('2027-01-05', { feeling: 'good' }))
    const cleared = apply(doc, updateDay('2027-01-05', { feeling: null }), 8)
    expect(cleared.days['2027-01-05']).toMatchObject({ deleted: true, updatedAt: 8 })
    expect(firstDiaryDay(cleared)).toBeNull()
    const again = apply(cleared, updateDay('2027-01-05', { bloating: true }), 9)
    expect(again.days['2027-01-05']).toMatchObject({
      deleted: false,
      bloating: true,
      feeling: null,
    })
  })

  test('today can be written about; a day to come or a day that does not exist cannot', () => {
    expect(dayNotes(apply(start, updateDay(TODAY, { feeling: 'good' })), TODAY).feeling).toBe(
      'good',
    )
    expect(apply(start, updateDay('2027-01-11', { feeling: 'good' }))).toBe(start)
    expect(apply(start, updateDay('2027-02-30', { feeling: 'good' }))).toBe(start)
    expect(apply(start, updateDay('today', { feeling: 'good' }))).toBe(start)
  })

  test('a feeling the app does not know is never saved', () => {
    const awful = { feeling: 'awful' } as unknown as Partial<DayNotes>
    expect(apply(start, updateDay('2027-01-05', awful))).toBe(start)
  })
})

describe('isBadDay', () => {
  test('a day felt bad, or came with a stomach ache or bloating', () => {
    expect(isBadDay({ ...NOTHING, feeling: 'bad' })).toBe(true)
    expect(isBadDay({ ...NOTHING, stomachAche: true })).toBe(true)
    expect(isBadDay({ ...NOTHING, feeling: 'good', bloating: true })).toBe(true)
  })

  test('a good day, a so-so day and a day with only a note are not', () => {
    expect(isBadDay(NOTHING)).toBe(false)
    expect(isBadDay({ ...NOTHING, feeling: 'good' })).toBe(false)
    expect(isBadDay({ ...NOTHING, feeling: 'so-so', note: 'Tired' })).toBe(false)
  })
})

describe('mealLabel', () => {
  test('puts each kind of dinner in words', () => {
    expect(mealLabel({ kind: 'cooked', dishId: 'd', recipeId: 'stew', name: 'Stew' })).toBe('Stew')
    expect(mealLabel({ kind: 'leftovers', dishId: 'd', recipeId: 'stew', name: 'Stew' })).toBe(
      'Leftovers of Stew',
    )
    expect(mealLabel({ kind: 'ateOut', dishId: 'd', what: 'Sushi' })).toBe('Ate out: Sushi')
    expect(mealLabel({ kind: 'ateOut', dishId: 'd', what: null })).toBe('Ate out or takeout')
  })
})

describe('diary', () => {
  const doc = docWith(
    [
      dish('a', 'stew', cooked('2027-01-05')),
      dish('b', 'curry', leftovers('2027-01-06', 'stew')),
      dish('c', 'tacos', out('2027-01-07', 'Sushi')),
      dish('d', 'curry', cooked('2027-01-05')),
      dish('waiting', 'tacos', null),
      dish('removed', 'tacos', cooked('2027-01-08'), { deleted: true }),
      dish('in-removed-plan', 'tacos', cooked('2027-01-08'), { planId: 'removed' }),
    ],
    { '2027-01-08': { ate: "Soup at mum's" }, '2027-01-06': { feeling: 'bad', note: 'Heartburn' } },
  )

  test('has one entry for every day asked for, latest first', () => {
    const days = diary(doc, '2027-01-04', '2027-01-08')
    expect(days.map((day) => day.date)).toEqual([
      '2027-01-08',
      '2027-01-07',
      '2027-01-06',
      '2027-01-05',
      '2027-01-04',
    ])
    expect(diary(doc, '2027-01-08', '2027-01-08')).toHaveLength(1)
    expect(diary(doc, '2027-01-09', '2027-01-08')).toEqual([])
  })

  test('shows what was ticked off on the plans that day, in the order it was ticked', () => {
    const words = Object.fromEntries(
      diary(doc, '2027-01-04', '2027-01-08').map((day) => [day.date, eatenWords(day)]),
    )
    expect(words).toEqual({
      '2027-01-08': ["Soup at mum's"],
      '2027-01-07': ['Ate out: Sushi'],
      '2027-01-06': ['Leftovers of Stew'],
      '2027-01-05': ['Stew', 'Curry'],
      '2027-01-04': [],
    })
  })

  test('each meal names its dish, so its day can be changed', () => {
    const [, , leftoversDay, cookedDay] = diary(doc, '2027-01-04', '2027-01-08')
    expect(leftoversDay?.meals).toEqual([
      { kind: 'leftovers', dishId: 'b', recipeId: 'stew', name: 'Stew' },
    ])
    expect(cookedDay?.meals[0]).toEqual({
      kind: 'cooked',
      dishId: 'a',
      recipeId: 'stew',
      name: 'Stew',
    })
  })

  test('carries what was written about the day', () => {
    const [, , felt, plain] = diary(doc, '2027-01-04', '2027-01-08')
    expect(felt?.notes).toEqual({ ...NOTHING, feeling: 'bad', note: 'Heartburn' })
    expect(plain?.notes).toEqual(NOTHING)
  })

  test('leaves out dishes that were removed and plans that were removed', () => {
    const [latest] = diary(doc, '2027-01-08', '2027-01-08')
    expect(latest?.meals).toEqual([])
  })

  test('a recipe that is removed, or gone for good, is still named', () => {
    const gone = deepFreeze(
      putRow(doc, 'recipes', recipe('stew', 'Stew', { deleted: true, gone: true })),
    )
    expect(eatenWords(diary(gone, '2027-01-06', '2027-01-06')[0]!)).toEqual(['Leftovers of Stew'])
  })

  test("a day with a dish from a plan and a line of the user's own shows both", () => {
    const both = apply(doc, updateDay('2027-01-07', { ate: 'and ice cream' }))
    expect(eatenWords(diary(both, '2027-01-07', '2027-01-07')[0]!)).toEqual([
      'Ate out: Sushi',
      'and ice cream',
    ])
  })
})

describe('firstDiaryDay', () => {
  test('is null while nothing is in the diary', () => {
    expect(firstDiaryDay(docWith([dish('waiting', 'stew', null)]))).toBeNull()
  })

  test('is the earliest day with a dinner or something written', () => {
    const dishes = [
      dish('a', 'stew', cooked('2027-01-05')),
      dish('b', 'curry', cooked('2027-01-07')),
    ]
    expect(firstDiaryDay(docWith(dishes))).toBe('2027-01-05')
    expect(firstDiaryDay(docWith(dishes, { '2027-01-02': { note: 'Started the diary' } }))).toBe(
      '2027-01-02',
    )
  })
})

describe('badDays', () => {
  const doc = docWith(
    [
      dish('a', 'stew', cooked('2027-01-04')),
      dish('b', 'curry', cooked('2027-01-05')),
      dish('c', 'tacos', out('2027-01-08', null)),
    ],
    {
      '2027-01-03': { feeling: 'good' },
      '2027-01-05': { feeling: 'bad' },
      '2027-01-06': { feeling: 'so-so' },
      '2027-01-09': { stomachAche: true, ate: 'Leftover pizza' },
    },
  )

  test('lists the days that felt bad, latest first', () => {
    expect(badDays(doc).map(({ day }) => day.date)).toEqual(['2027-01-09', '2027-01-05'])
  })

  test('each with what was eaten that day and the day before', () => {
    const eaten = badDays(doc).map(({ day, dayBefore }) => [
      dayBefore.date,
      eatenWords(dayBefore),
      eatenWords(day),
    ])
    expect(eaten).toEqual([
      ['2027-01-08', ['Ate out or takeout'], ['Leftover pizza']],
      ['2027-01-04', ['Stew'], ['Curry']],
    ])
  })

  test('a day that was cleared is no longer listed', () => {
    const cleared = apply(doc, updateDay('2027-01-05', { feeling: null }))
    expect(badDays(cleared).map(({ day }) => day.date)).toEqual(['2027-01-09'])
    expect(badDays(docWith([]))).toEqual([])
  })
})

describe('recipeFeeling', () => {
  const doc = docWith(
    [
      dish('a', 'stew', cooked('2027-01-04')),
      dish('b', 'curry', leftovers('2027-01-05', 'stew')),
      dish('c', 'stew', cooked('2027-01-07')),
      dish('twice', 'stew', cooked('2027-01-07')),
      dish('d', 'tacos', cooked('2027-01-08')),
      dish('e', 'curry', out('2027-01-09', 'Stew at the pub')),
    ],
    {
      '2027-01-05': { feeling: 'bad' },
      '2027-01-07': { bloating: true },
      '2027-01-08': { feeling: 'good' },
      '2027-01-09': { feeling: 'bad' },
    },
  )

  test('counts the days the recipe was eaten, cooked or as leftovers, and the bad ones among them', () => {
    expect(recipeFeeling(doc, 'stew')).toEqual({ days: 3, badDays: 2 })
  })

  test('a recipe eaten only on good days, or never, has no bad days', () => {
    expect(recipeFeeling(doc, 'tacos')).toEqual({ days: 1, badDays: 0 })
    expect(recipeFeeling(doc, 'curry')).toEqual({ days: 0, badDays: 0 })
    expect(recipeFeeling(doc, 'nope')).toEqual({ days: 0, badDays: 0 })
  })
})
