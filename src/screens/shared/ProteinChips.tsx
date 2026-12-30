import { useDoc } from '../../app/store'
import { proteinName } from '../../core/proteins'
import type { Recipe } from '../../core/types'
import { Chip } from '../../ui/Chip'

/** A recipe's proteins as labels: the main one filled, the supplemental ones outlined. */
export function ProteinChips({ recipe }: { recipe: Recipe }) {
  const doc = useDoc()
  return (
    <span className="flex flex-wrap gap-1.5">
      <Chip>{proteinName(doc, recipe.mainProteinId)}</Chip>
      {recipe.otherProteinIds.map((id) => (
        <Chip key={id} tone="muted">
          {proteinName(doc, id)}
        </Chip>
      ))}
    </span>
  )
}
