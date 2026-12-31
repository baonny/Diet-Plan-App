import { Pencil, Trash2 } from 'lucide-react'
import { useId } from 'react'
import { useDispatch, useDoc } from '../../app/store'
import { removeProtein } from '../../core/proteins'
import { recipesByProtein, type ProteinRecipes } from '../../core/recipes'
import type { Id, Protein } from '../../core/types'
import { Card } from '../../ui/Card'
import { IconButton } from '../../ui/IconButton'
import { useToast } from '../../ui/useToast'
import { renameProteinId } from './elementIds'
import { PlainList } from './PlainList'
import { useFocusAfterRender } from './useFocusAfterRender'
import { countOf } from './words'

function removeButtonId(proteinId: Id): string {
  return `remove-protein-${proteinId}`
}

/** The proteins in use, each with its number of recipes and the ways to rename and remove it. */
export function ProteinList({ onRename }: { onRename: (protein: Protein) => void }) {
  const dispatch = useDispatch()
  const toast = useToast()
  const focusAfterRender = useFocusAfterRender()
  const keepOneId = useId()
  const rows = recipesByProtein(useDoc()).filter(({ protein }) => !protein.deleted)
  const isOnlyOne = rows.length === 1

  function remove({ protein, recipes }: ProteinRecipes, neighbour: ProteinRecipes | undefined) {
    // The row is about to go: the focus moves to the same button of the row beside it.
    if (neighbour !== undefined) focusAfterRender(removeButtonId(neighbour.protein.id))
    const undo = dispatch(removeProtein(protein.id))
    const removed = `${protein.name} removed`
    toast({
      message:
        recipes.length === 0
          ? removed
          : `${removed}. Its ${countOf(recipes.length, 'recipe')} can't be picked for new plans until you bring it back.`,
      action: { label: 'Undo', onAction: undo },
    })
  }

  // Only after a sync in which each device removed what the other one kept.
  if (rows.length === 0) {
    return <p className="text-ink-muted">You have no proteins. Add one below.</p>
  }
  return (
    <Card className="py-2">
      <PlainList className="divide-y divide-line">
        {rows.map((row, index) => {
          const { protein, recipes } = row
          return (
            <li key={protein.id} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="font-bold wrap-anywhere">{protein.name}</p>
                <p className="text-sm text-ink-muted">
                  {recipes.length === 0 ? 'No recipes yet' : countOf(recipes.length, 'recipe')}
                </p>
                {isOnlyOne && (
                  <p id={keepOneId} className="text-sm text-ink-muted">
                    Keep at least one protein.
                  </p>
                )}
              </div>
              <IconButton
                id={renameProteinId(protein.id)}
                icon={Pencil}
                aria-label={`Rename ${protein.name}`}
                onClick={() => onRename(protein)}
              />
              <IconButton
                id={removeButtonId(protein.id)}
                icon={Trash2}
                aria-label={`Remove ${protein.name}`}
                aria-describedby={isOnlyOne ? keepOneId : undefined}
                disabled={isOnlyOne}
                onClick={() => remove(row, rows[index + 1] ?? rows[index - 1])}
              />
            </li>
          )
        })}
      </PlainList>
    </Card>
  )
}
