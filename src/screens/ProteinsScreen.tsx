import { useState } from 'react'
import type { Protein } from '../core/types'
import { PageHeader } from '../ui/PageHeader'
import { Section } from '../ui/Section'
import { AddProtein } from './recipes/AddProtein'
import { ProteinList } from './recipes/ProteinList'
import { RemovedProteins } from './recipes/RemovedProteins'
import { RenameProteinSheet } from './recipes/RenameProteinSheet'

/** Adds, renames, removes and restores the proteins that recipes and plans are sorted by. */
export function ProteinsScreen() {
  const [renaming, setRenaming] = useState<Protein | null>(null)

  return (
    <>
      <PageHeader title="Proteins" back={{ to: '/settings', label: 'Settings' }} />
      <div className="flex flex-col gap-6">
        <Section title="Your proteins">
          <ProteinList onRename={setRenaming} />
        </Section>
        <Section title="Add a protein">
          <AddProtein />
        </Section>
        <RemovedProteins />
      </div>
      <RenameProteinSheet protein={renaming} onClose={() => setRenaming(null)} />
    </>
  )
}
