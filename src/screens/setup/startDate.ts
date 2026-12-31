import type { IsoDate } from '../../core/types'

// The date maths is right from the year 100 on, and a plan has to end before the year 10000.
export const FIRST_START: IsoDate = '0100-01-01'
export const LAST_START: IsoDate = '9999-11-30'

/** What is wrong with the date in the field, in words. Nothing while it is empty or fine. */
export function startDateError(date: string): string | undefined {
  if (date === '' || canStartOn(date)) return undefined
  // A year of five digits or more is longer text, and would not compare as later.
  return date.length > LAST_START.length || date > LAST_START
    ? 'That date is too far away. Choose an earlier one.'
    : 'Check the year. It needs all four digits.'
}

/** True for a date a plan can start on. An empty date, or one with a year out of range, is not. */
export function canStartOn(date: string): boolean {
  return date.length === FIRST_START.length && date >= FIRST_START && date <= LAST_START
}
