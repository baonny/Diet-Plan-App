import { useDoc } from '../../app/store'
import type { Dish } from '../../core/types'
import { Card } from '../../ui/Card'
import { Chip } from '../../ui/Chip'
import { Section } from '../../ui/Section'
import { dishRows } from './dishRows'

/**
 * The dishes a plan took over from the plan before it that fit none of its protein groups.
 * They are listed, not chosen here.
 */
export function CarriedOver({ dishes }: { dishes: Dish[] }) {
  const doc = useDoc()

  return (
    <Section title="Carried over" count={dishes.length}>
      <Card className="py-1">
        <ul role="list" className="divide-y divide-line">
          {dishRows(doc, dishes).map(({ dish, name, protein }) => (
            <li key={dish.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2.5">
              <span className="font-bold">{name}</span>
              {protein !== null && <Chip>{protein}</Chip>}
            </li>
          ))}
        </ul>
      </Card>
    </Section>
  )
}
