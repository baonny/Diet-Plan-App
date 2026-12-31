import { ExternalLink } from 'lucide-react'
import { buttonClasses } from '../../ui/buttonBase'

/** Opens the recipe's video or web page in a new tab, with the name of the site beside it. */
export function RecipeLink({ link, host }: { link: string; host: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClasses('secondary', 'md')}
      >
        <ExternalLink aria-hidden className="size-5 shrink-0" />
        Open recipe link
        <span className="sr-only">(opens in a new tab)</span>
      </a>
      <span className="min-w-0 text-sm wrap-anywhere text-ink-muted">{host}</span>
    </p>
  )
}
