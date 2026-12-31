import type { IsoDate } from '../../core/types'

// The date maths is right from the year 100 on, and a plan has to end before the year 10000.
export const FIRST_START: IsoDate = '0100-01-01'
export const LAST_START: IsoDate = '9999-11-30'

/** True for a date a plan can start on. An empty date, or one with a year out of range, is not. */
export function canStartOn(date: string): boolean {
  return date.length === FIRST_START.length && date >= FIRST_START && date <= LAST_START
}
