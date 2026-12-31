import { useDispatch, useDoc } from '../../app/store'
import { restoreProtein } from '../../core/proteins'
import type { Id, Protein } from '../../core/types'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Section } from '../../ui/Section'
import { useToast } from '../../ui/useToast'
import { renameProteinId } from './elementIds'
import { PlainList } from './PlainList'
import { proteinNameError, removedProteins } from './selectors'
import { useFocusAfterRender } from './useFocusAfterRender'

function restoreButtonId(proteinId: Id): string {
  return `restore-protein-${proteinId}`
}

/** The proteins that were removed, each with a way back. Shows nothing when there are none. */
export function RemovedProteins() {
  const dispatch = useDispatch()
  const toast = useToast()
  const focusAfterRender = useFocusAfterRender()
  const doc = useDoc()
  const proteins = removedProteins(doc)

  function restore(protein: Protein, neighbour: Protein | undefined) {
    // The row is about to go: the focus moves to the next one, or follows the protein to its row.
    focusAfterRender(neighbour ? restoreButtonId(neighbour.id) : renameProteinId(protein.id))
    const undo = dispatch(restoreProtein(protein.id))
    toast({
      message: `${protein.name} is back`,
      tone: 'success',
      action: { label: 'Undo', onAction: undo },
    })
  }

  if (proteins.length === 0) return null
  return (
    <Section title="Removed" count={proteins.length}>
      <Card className="py-2">
        <PlainList className="divide-y divide-line">
          {proteins.map((protein, index) => {
            // Another protein may have taken the name since this one was removed.
            const nameTaken = proteinNameError(doc, protein.name, protein.id)
            return (
              <li key={protein.id} className="flex items-center gap-3 py-2">
                <p className="min-w-0 flex-1 font-bold wrap-anywhere">{protein.name}</p>
                <Button
                  id={restoreButtonId(protein.id)}
                  variant="secondary"
                  aria-label={`Restore ${protein.name}`}
                  disabled={nameTaken !== undefined}
                  disabledReason={nameTaken}
                  onClick={() => restore(protein, proteins[index + 1] ?? proteins[index - 1])}
                >
                  Restore
                </Button>
              </li>
            )
          })}
        </PlainList>
      </Card>
    </Section>
  )
}
