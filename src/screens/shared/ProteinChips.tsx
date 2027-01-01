import { useDoc } from '../../app/store'
import { proteinName } from '../../core/proteins'
import type { Recipe } from '../../core/types'
import { Chip } from '../../ui/Chip'

/**
 * The word between a recipe's main protein and the outlined ones it also contains. Shown as
 * "Also", which fits a narrow card, and read out in full.
 */
export function AlsoContains() {
  return (
    <span className="text-sm text-ink-muted">
      Also<span className="sr-only"> contains</span>
    </span>
  )
}

/** A recipe's proteins as labels: the main one filled, then "Also" and the others outlined. */
export function ProteinChips({ recipe }: { recipe: Recipe }) {
  const doc = useDoc()
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Chip>{proteinName(doc, recipe.mainProteinId)}</Chip>
      {recipe.otherProteinIds.length > 0 && <AlsoContains />}
      {recipe.otherProteinIds.map((id) => (
        <Chip key={id} tone="muted">
          {proteinName(doc, id)}
        </Chip>
      ))}
    </span>
  )
}
