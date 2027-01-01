import { useDispatch, useDoc } from '../../app/store'
import {
  canRemoveProteinForGood,
  removeProteinForGood,
  removedProteins,
  restoreProtein,
} from '../../core/proteins'
import type { Protein } from '../../core/types'
import { useToast } from '../../ui/useToast'
import { RemovedList } from '../shared/RemovedList'
import { renameProteinId } from './elementIds'
import { proteinNameError } from './selectors'
import { useFocusAfterRender } from './useFocusAfterRender'

function restoreButtonId(protein: Protein): string {
  return `restore-protein-${protein.id}`
}

/** The proteins that were removed, each with a way back and a way to remove it for good. */
export function RemovedProteins() {
  const dispatch = useDispatch()
  const toast = useToast()
  const focusAfterRender = useFocusAfterRender()
  const doc = useDoc()

  function restore(protein: Protein, neighbour: Protein | undefined) {
    // The row is about to go: the focus moves to the next one, or follows the protein to its row.
    focusAfterRender(neighbour ? restoreButtonId(neighbour) : renameProteinId(protein.id))
    const undo = dispatch(restoreProtein(protein.id))
    toast({
      message: `${protein.name} is back`,
      tone: 'success',
      action: { label: 'Undo', onAction: undo },
    })
  }

  function removeForGood(protein: Protein) {
    dispatch(removeProteinForGood(protein.id))
    toast({ message: `${protein.name} is gone for good` })
  }

  return (
    <RemovedList
      title="Removed proteins"
      items={removedProteins(doc)}
      name={(protein) => protein.name}
      restoreId={restoreButtonId}
      // Another protein may have taken the name since this one was removed.
      restoreBlocked={(protein) => proteinNameError(doc, protein.name, protein.id)}
      forGoodBlocked={(protein) =>
        canRemoveProteinForGood(doc, protein.id) ? undefined : 'Some recipes still use it.'
      }
      onRestore={restore}
      onRemoveForGood={removeForGood}
    >
      Older plans still show its name. Recipes that also contain it lose that label.
    </RemovedList>
  )
}
