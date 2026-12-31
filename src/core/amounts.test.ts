import { describe, expect, test } from 'vitest'
import { addAmounts } from './amounts'

describe('addAmounts', () => {
  test('adds up amounts in the same measure', () => {
    expect(addAmounts(['2 cloves', '3 cloves'])).toEqual(['5 cloves'])
    expect(addAmounts(['200 g', '300 g', '50 g'])).toEqual(['550 g'])
    expect(addAmounts(['1', '2'])).toEqual(['3'])
  })

  test('knows a measure however it is spelled', () => {
    expect(addAmounts(['1 tablespoon', '2 tbsp'])).toEqual(['3 tbsp'])
    expect(addAmounts(['200g', '300 Grams'])).toEqual(['500 g'])
    expect(addAmounts(['1 lb.', '2 lbs'])).toEqual(['3 lb'])
    expect(addAmounts(['1 clove', '1 CLOVE'])).toEqual(['2 cloves'])
  })

  test('reads fractions and decimals, and writes halves and quarters as fractions', () => {
    expect(addAmounts(['1/2 cup', '1/4 cup'])).toEqual(['3/4 cup'])
    expect(addAmounts(['1½ cups', '1 1/2 cups'])).toEqual(['3 cups'])
    expect(addAmounts(['½', '1'])).toEqual(['1 1/2'])
    expect(addAmounts(['1,5 kg', '0.5 kg'])).toEqual(['2 kg'])
    expect(addAmounts(['1/3 cup', '1/3 cup'])).toEqual(['0.67 cup'])
    expect(addAmounts(['0.1 l', '0.25 l'])).toEqual(['0.35 l'])
  })

  test('names one of something in the singular', () => {
    expect(addAmounts(['1/2 clove', '1/2 clove'])).toEqual(['1 clove'])
    expect(addAmounts(['1/2 pinch', '1 pinch'])).toEqual(['1 1/2 pinches'])
  })

  test('keeps different measures apart, each where it first stood', () => {
    expect(addAmounts(['2 cloves', '1 head', '3 cloves', '100 g', '1 head'])).toEqual([
      '5 cloves',
      '1 head',
      '100 g',
      '1 head',
    ])
    expect(addAmounts(['2', '1 can', '3'])).toEqual(['5', '1 can'])
  })

  test('converts nothing', () => {
    expect(addAmounts(['500 g', '1 kg'])).toEqual(['500 g', '1 kg'])
    expect(addAmounts(['1 tsp', '1 tbsp'])).toEqual(['1 tsp', '1 tbsp'])
  })

  test('leaves alone what stands alone or is not one plain number', () => {
    expect(addAmounts(['2 Cloves'])).toEqual(['2 Cloves'])
    expect(addAmounts(['a handful', 'a handful'])).toEqual(['a handful', 'a handful'])
    expect(addAmounts(['2-3', '1'])).toEqual(['2-3', '1'])
    expect(addAmounts(['1 large', '2 large'])).toEqual(['1 large', '2 large'])
    expect(addAmounts(['1/0 cup', '1 cup'])).toEqual(['1/0 cup', '1 cup'])
    expect(addAmounts([])).toEqual([])
  })
})
