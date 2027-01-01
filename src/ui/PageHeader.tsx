import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Hint } from './Hint'

export interface PageHeaderProps {
  title: string
  subtitle?: string
  /** A link to the screen above this one. `label` names that screen, for example "Recipes". */
  back?: { to: string; label: string }
  /** Buttons shown on the right. */
  actions?: ReactNode
}

/** The heading at the top of every screen. */
export function PageHeader({ title, subtitle, back, actions }: PageHeaderProps) {
  return (
    <header className="flex items-start gap-1 pb-4">
      {back !== undefined && (
        <Hint text={`Back to ${back.label}`}>
          {(hint) => (
            <Link
              {...hint}
              to={back.to}
              aria-label={`Back to ${back.label}`}
              className="pressable -ml-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary"
            >
              <ChevronLeft aria-hidden className="size-6" />
            </Link>
          )}
        </Hint>
      )}
      <div className="min-w-0 flex-1 py-1.5">
        <h1 className="text-2xl leading-8 font-extrabold text-balance wrap-anywhere lg:text-3xl lg:leading-9">
          {title}
        </h1>
        {subtitle !== undefined && <p className="text-ink-muted">{subtitle}</p>}
      </div>
      {actions !== undefined && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}
