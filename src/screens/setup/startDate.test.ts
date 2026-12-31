import { describe, expect, test } from 'vitest'
import { formatDay, planEnd } from '../../core/dates'
import { canStartOn, FIRST_START, LAST_START, startDateError } from './startDate'

describe('startDateError', () => {
  test('says nothing about a date a plan can start on, or while no date is chosen', () => {
    expect(startDateError('2027-01-04')).toBeUndefined()
    expect(startDateError(LAST_START)).toBeUndefined()
    expect(startDateError('')).toBeUndefined()
  })

  test('asks for the whole year when it was typed short', () => {
    expect(startDateError('0027-01-04')).toBe('Check the year. It needs all four digits.')
  })

  test('says so in its own words when the date is too far away', () => {
    const tooFar = 'That date is too far away. Choose an earlier one.'
    expect(startDateError('9999-12-01')).toBe(tooFar)
    expect(startDateError('10000-01-01')).toBe(tooFar)
    expect(startDateError('275760-09-13')).toBe(tooFar)
  })
})

describe('canStartOn', () => {
  test('takes an ordinary date', () => {
    expect(canStartOn('2027-01-04')).toBe(true)
  })

  test('refuses an empty date', () => {
    expect(canStartOn('')).toBe(false)
  })

  test('refuses a year typed with two digits, which the date maths would get wrong', () => {
    expect(canStartOn('0027-01-04')).toBe(false)
    expect(canStartOn('0099-12-31')).toBe(false)
    expect(canStartOn(FIRST_START)).toBe(true)
  })

  test('refuses a date so late that the plan would end after the year 9999', () => {
    expect(canStartOn('9999-12-01')).toBe(false)
    expect(canStartOn(LAST_START)).toBe(true)
  })

  test('refuses a year of more than four digits', () => {
    expect(canStartOn('10000-01-01')).toBe(false)
    expect(canStartOn('275760-09-13')).toBe(false)
  })

  test('the first and the last date it takes can be worked with, as a week and as a month', () => {
    expect(formatDay(FIRST_START)).toBe('Fri 1 Jan')
    expect(planEnd('month', FIRST_START)).toBe('0100-01-31')
    expect(planEnd('week', LAST_START)).toBe('9999-12-06')
    expect(planEnd('month', LAST_START)).toBe('9999-12-29')
  })
})
