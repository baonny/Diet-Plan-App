import { Ellipsis, Refrigerator, Store } from 'lucide-react'
import { motion } from 'motion/react'
import { Link } from 'react-router'
import { useDoc } from '../../app/store'
import { isGone } from '../../core/doc'
import { proteinName } from '../../core/proteins'
import type { Dish, IsoDate } from '../../core/types'
import { Card } from '../../ui/Card'
import { Checkbox } from '../../ui/Checkbox'
import { Chip } from '../../ui/Chip'
import { cx } from '../../ui/cx'
import { IconButton } from '../../ui/IconButton'
import { transitions } from '../../ui/motion'
import { PhotoFrame } from '../../ui/PhotoFrame'
import { useRecipePath } from '../shared/cameFrom'
import { RecipePhoto } from '../shared/RecipePhoto'
import { recipeName } from './dishOrder'
import { outcomeWords } from './planWords'

interface DishRowProps {
  dish: Dish
  /** True while the row waits in the list it is about to leave: its side button is off. */
  leaving: boolean
  /** True for a row that has just changed list: it is drawn over the rows it slides past. */
  inFront: boolean
  today: IsoDate
  onCooked: () => void
  onPutBack: () => void
  /** Opens the sheet with everything else that can be done with the dish. */
  onMore: () => void
}

const photoBox = 'w-12 shrink-0 rounded-control'
const titleBox = 'flex min-w-0 flex-1 items-center gap-3'

/**
 * One dish of a plan: a tick box, the recipe, and a button for everything else. The row looks
 * the way the dish is now (to cook, cooked, or dropped), whichever list it is shown in.
 */
export function DishRow({
  dish,
  leaving,
  inFront,
  today,
  onCooked,
  onPutBack,
  onMore,
}: DishRowProps) {
  const doc = useDoc()
  const recipePath = useRecipePath()
  const recipe = doc.recipes[dish.recipeId]
  const name = recipeName(doc, dish.recipeId)
  const { outcome } = dish
  const toCook = outcome === null
  const DroppedIcon = outcome?.kind === 'ateOut' ? Store : Refrigerator

  const title = (
    <>
      {recipe === undefined ? (
        <PhotoFrame src={null} alt="" ratio="square" className={photoBox} />
      ) : (
        <RecipePhoto recipe={recipe} ratio="square" className={photoBox} />
      )}
      {/* As tall as a name with a chip under it in every state, so a row keeps its height when
          it is ticked. A row with nothing to say under the name shows the name in the middle. */}
      <span className="flex min-h-13.5 min-w-0 flex-col justify-center gap-0.5">
        <span className={cx('font-bold wrap-anywhere', !toCook && 'text-ink-muted line-through')}>
          {name}
        </span>
        <span className="flex min-h-7 flex-wrap items-center gap-1.5 text-sm text-ink-muted empty:hidden">
          {toCook ? (
            <>
              {recipe !== undefined && <Chip>{proteinName(doc, recipe.mainProteinId)}</Chip>}
              {dish.carriedFrom !== undefined && <Chip tone="muted">Carried over</Chip>}
              {recipe?.deleted && '(recipe removed)'}
            </>
          ) : (
            outcomeWords(doc, outcome, today)
          )}
        </span>
      </span>
    </>
  )

  return (
    <motion.li
      layout="position"
      // The same id in both lists, so a row that changes list travels there from where it was.
      layoutId={dish.id}
      transition={transitions.rowMove}
      data-dish={dish.id}
      className={inFront ? 'relative z-10' : undefined}
    >
      <Card className="flex items-center gap-2 px-2 py-2">
        {outcome?.kind === 'leftovers' || outcome?.kind === 'ateOut' ? (
          <span className="flex size-11 shrink-0 items-center justify-center">
            <span className="flex size-8 items-center justify-center rounded-full bg-tint text-ink-muted">
              <DroppedIcon aria-hidden className="size-5" />
            </span>
          </span>
        ) : (
          <Checkbox
            aria-label={`Cooked: ${name}`}
            checked={!toCook}
            onChange={toCook ? onCooked : onPutBack}
          />
        )}
        {recipe === undefined || isGone(recipe) ? (
          <div className={titleBox}>{title}</div>
        ) : (
          <Link to={recipePath(recipe.id)} className={cx('pressable rounded-control', titleBox)}>
            {title}
          </Link>
        )}
        {/* One button in every state: the sheet it opens gives the focus back to it. It is off
            while the row waits to move, so a second press cannot undo the first by mistake. */}
        <IconButton
          icon={Ellipsis}
          label="More"
          aria-label={`More for ${name}`}
          aria-haspopup="dialog"
          disabled={leaving}
          onClick={onMore}
        />
      </Card>
    </motion.li>
  )
}
