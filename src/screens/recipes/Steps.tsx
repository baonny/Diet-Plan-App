import { Section } from '../../ui/Section'
import { cx } from '../../ui/cx'
import { CrossOff } from './CrossOff'
import { useCrossedOff } from './useCrossedOff'

interface StepsProps {
  steps: string[]
  /** True when the recipe has a link to open: that is where the method is, if not here. */
  hasLink: boolean
}

/** A recipe's steps, numbered. A tap crosses one off while cooking. */
export function Steps({ steps, hasLink }: StepsProps) {
  const [crossed, toggle] = useCrossedOff()

  return (
    <Section title="Steps">
      {steps.length === 0 ? (
        <p className="text-ink-muted">
          No steps written down.{hasLink && ' Open the link for the method.'}
        </p>
      ) : (
        // The numbers are written out, so each sits inside the line that a tap crosses off.
        <ol role="list" className="flex flex-col gap-1 text-lg">
          {steps.map((step, index) => (
            <li key={index}>
              <CrossOff
                crossed={crossed.has(index)}
                onToggle={() => toggle(index)}
                className="items-start gap-3"
              >
                <span
                  aria-hidden
                  className={cx(
                    // Wide enough for the longest number, so "10." stays on one line.
                    'shrink-0 text-right font-extrabold whitespace-nowrap tabular-nums',
                    steps.length < 10 ? 'min-w-6' : 'min-w-9',
                    !crossed.has(index) && 'text-primary',
                  )}
                >
                  {index + 1}.
                </span>
                <span className="min-w-0">{step}</span>
              </CrossOff>
            </li>
          ))}
        </ol>
      )}
    </Section>
  )
}
