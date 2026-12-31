import type { Ingredient } from '../../core/types'
import { Card } from '../../ui/Card'
import { Section } from '../../ui/Section'
import { CrossOff } from './CrossOff'
import { PlainList } from './PlainList'
import { useCrossedOff } from './useCrossedOff'

/** A recipe's ingredients. A tap crosses one off while cooking. */
export function Ingredients({ ingredients }: { ingredients: Ingredient[] }) {
  const [crossed, toggle] = useCrossedOff()

  return (
    <Section title="Ingredients" count={ingredients.length}>
      {ingredients.length === 0 ? (
        <p className="text-ink-muted">No ingredients listed.</p>
      ) : (
        <Card className="py-1">
          <PlainList className="divide-y divide-line">
            {ingredients.map(({ amount, name }, index) => (
              <li key={index}>
                <CrossOff
                  crossed={crossed.has(index)}
                  onToggle={() => toggle(index)}
                  className="items-center"
                >
                  <span>
                    {amount !== null && <strong className="font-extrabold">{amount} </strong>}
                    {name}
                  </span>
                </CrossOff>
              </li>
            ))}
          </PlainList>
        </Card>
      )}
    </Section>
  )
}
