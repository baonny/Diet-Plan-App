import { Link } from 'react-router'
import type { Recipe } from '../../core/types'

/** A quiet line that names the dishes the list cannot cover. Each name opens that recipe's form. */
export function NoIngredientsNote({ recipes }: { recipes: Recipe[] }) {
  if (recipes.length === 0) return null

  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
      <span>
        {recipes.length === 1 ? '1 dish has' : `${recipes.length} dishes have`} no ingredients yet.
        Add them to:
      </span>
      {recipes.map((recipe, index) => (
        <span key={recipe.id}>
          <Link
            to={`/recipes/${recipe.id}/edit`}
            aria-label={`Add ingredients to ${recipe.name}`}
            className="pressable inline-flex min-h-11 min-w-11 items-center rounded-control font-bold text-primary underline underline-offset-2"
          >
            {recipe.name}
          </Link>
          {index < recipes.length - 1 && ','}
        </span>
      ))}
    </p>
  )
}
