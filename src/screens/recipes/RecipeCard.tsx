import { Link } from 'react-router'
import { useDoc } from '../../app/store'
import { lastCookedHint } from '../../core/dishes'
import { proteinName } from '../../core/proteins'
import type { IsoDate, Recipe } from '../../core/types'
import { Card } from '../../ui/Card'
import { Chip } from '../../ui/Chip'
import { RecipePhoto } from '../shared/RecipePhoto'
import { recipeCardId } from './elementIds'

/** A recipe in the recipe list: one link to its page. */
export function RecipeCard({ recipe, today }: { recipe: Recipe; today: IsoDate }) {
  const doc = useDoc()

  return (
    <Link
      id={recipeCardId(recipe.id)}
      to={`/recipes/${recipe.id}`}
      className="pressable block h-full rounded-card"
    >
      <Card flush className="h-full">
        <RecipePhoto recipe={recipe} />
        <div className="flex flex-col gap-1.5 p-3">
          {/* Two lines at most. The whole name shows on hover and on the recipe's own page. */}
          <p title={recipe.name} className="line-clamp-2 leading-snug font-bold wrap-anywhere">
            {recipe.name}
          </p>
          {recipe.otherProteinIds.length > 0 && (
            <span className="flex flex-wrap gap-1">
              <span className="sr-only">Also contains</span>
              {recipe.otherProteinIds.map((id) => (
                <Chip key={id} tone="muted" className="max-w-full">
                  <span className="truncate">{proteinName(doc, id)}</span>
                </Chip>
              ))}
            </span>
          )}
          <p className="text-sm text-ink-muted">{lastCookedHint(doc, recipe.id, today)}</p>
        </div>
      </Card>
    </Link>
  )
}
