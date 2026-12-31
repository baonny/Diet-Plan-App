/** A measure an amount can be given in: how it may be written, and how a sum of it is shown. */
interface Measure {
  /** Every spelling of it, as the inside of a regular expression. */
  pattern: string
  one: string
  many: string
}

function measure(pattern: string, one: string, many = one): Measure {
  return { pattern, one, many }
}

/** The measures the app knows. Any other word after a number is part of an ingredient's name. */
export const MEASURES: Measure[] = [
  measure('g|grams?', 'g'),
  measure('kg|kilograms?', 'kg'),
  measure('oz|ounces?', 'oz'),
  measure('lbs?|pounds?', 'lb'),
  measure('ml|millilit(?:er|re)s?', 'ml'),
  measure('l|lit(?:er|re)s?', 'l'),
  measure('tsp|teaspoons?', 'tsp'),
  measure('tbsp|tablespoons?', 'tbsp'),
  measure('cups?', 'cup', 'cups'),
  measure('cloves?', 'clove', 'cloves'),
  measure('cans?', 'can', 'cans'),
  measure('tins?', 'tin', 'tins'),
  measure('pieces?', 'piece', 'pieces'),
  measure('slices?', 'slice', 'slices'),
  measure('pinch(?:es)?', 'pinch', 'pinches'),
  measure('bunch(?:es)?', 'bunch', 'bunches'),
]

const UNITS = MEASURES.map(({ pattern }) => `(${pattern})`).join('|')
// A whole number or a decimal, a fraction, or both ("1 1/2"), then at most one measure.
// A range such as "2-3" is not one number, so it never adds up.
const AMOUNT = new RegExp(
  String.raw`^(?:(\d+(?:[.,]\d+)?)\s*)?(?:(\d+)/(\d+))?\s*(?:${UNITS})?\.?$`,
  'i',
)

interface Amount {
  value: number
  /** The place of its measure in MEASURES, or -1 for a bare number. */
  measure: number
}

/** Reads "2 cloves", "1½ cups" or "3". undefined for anything that is not one number. */
function readAmount(text: string): Amount | undefined {
  // "½" becomes " 1/2", so "1½" reads as 1 and 1/2 and not as 11/2.
  const spelled = text
    .replace(/[¼-¾⅐-⅞]/g, ' $&')
    .normalize('NFKD')
    .replaceAll('\u2044', '/')
    .trim()
  const [, whole, over, under, ...units] = AMOUNT.exec(spelled) ?? []
  if (whole === undefined && over === undefined) return undefined
  const fraction = over === undefined ? 0 : Number(over) / Number(under)
  const value = Number((whole ?? '0').replace(',', '.')) + fraction
  if (!Number.isFinite(value)) return undefined
  return { value, measure: units.findIndex((unit) => unit !== undefined) }
}

/** A sum in kitchen words: "5", "1 1/2", "3/4", or "0.33" when it is no quarter. */
function numberWords(value: number): string {
  const rounded = Math.round(value * 100) / 100
  const whole = Math.floor(rounded)
  const quarter = ['', '1/4', '1/2', '3/4'][(rounded - whole) * 4]
  if (quarter === undefined) return String(rounded)
  return [whole === 0 ? '' : String(whole), quarter].filter((part) => part !== '').join(' ') || '0'
}

function amountWords({ value, measure }: Amount): string {
  const unit = MEASURES[measure]
  if (unit === undefined) return numberWords(value)
  return `${numberWords(value)} ${value > 1 ? unit.many : unit.one}`
}

/**
 * Adds up the amounts that are given in the same measure: "2 cloves" and "3 cloves" become
 * "5 cloves", where the first of them stood. Everything else stays as it was written: an
 * amount on its own, one in another measure, and one that is not a plain number ("a handful").
 * Nothing is converted, so grams and kilograms stay apart.
 */
export function addAmounts(amounts: string[]): string[] {
  const read = amounts.map(readAmount)
  return amounts.flatMap((written, index) => {
    const amount = read[index]
    if (amount === undefined) return [written]
    const same = read.filter((other) => other?.measure === amount.measure)
    if (same.length === 1) return [written]
    // The sum stands in for the first of them; the others are in it.
    if (same[0] !== amount) return []
    const value = same.reduce((sum, other) => sum + (other?.value ?? 0), 0)
    return [amountWords({ value, measure: amount.measure })]
  })
}
