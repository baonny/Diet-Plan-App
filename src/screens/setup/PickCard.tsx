import { Check, Minus } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useRef } from 'react'
import type { Choice } from '../../core/dishes'
import { Card } from '../../ui/Card'
import { Chip } from '../../ui/Chip'
import { cx } from '../../ui/cx'
import { IconButton } from '../../ui/IconButton'
import { springs } from '../../ui/motion'
import { RecipePhoto } from '../shared/RecipePhoto'
import { pickedWords } from './words'

interface PickCardProps {
  /** The id of the card itself, so that the focus can be sent to it. */
  id: string
  choice: Choice
  /** The recipe's main protein, named in an either-or group, where the cards differ in it. */
  protein?: string
  /** When the recipe was last cooked, in words. */
  hint: string
  /** True while the group has room for one more dish. */
  hasRoom: boolean
  /** The line that says the group is full, when it is: the reason this card cannot be added. */
  fullHintId: string | undefined
  onPick: () => void
  onUnpick: () => void
}

/**
 * A recipe to tap into a group. Once picked it has an outline, a badge that says how often,
 * and a minus button beside the card (not inside it) that takes one off again.
 */
export function PickCard({
  id,
  choice,
  protein,
  hint,
  hasRoom,
  fullHintId,
  onPick,
  onUnpick,
}: PickCardProps) {
  const { recipe, picked, done, canAdd } = choice
  const card = useRef<HTMLButtonElement>(null)
  const isPicked = picked > 0
  const addable = canAdd && hasRoom
  // Every dish of it is cooked or swapped for leftovers, so none can be taken off.
  const locked = isPicked && done === picked
  // A card that is neither picked nor on offer steps back, but can still be read.
  const quiet = !isPicked && !addable

  function takeOff() {
    // The minus button goes with the last dish, so the focus moves to the card first.
    if (picked === 1) card.current?.focus()
    onUnpick()
  }

  return (
    <li className="relative">
      <button
        id={id}
        ref={card}
        type="button"
        aria-disabled={!addable}
        aria-describedby={hasRoom ? undefined : fullHintId}
        onClick={addable ? onPick : undefined}
        // A switched-off card must stay easy to read, so it does not fade like other buttons do.
        className="pressable block size-full rounded-card text-left aria-disabled:opacity-100!"
      >
        <Card
          flush
          className={cx(
            'flex h-full flex-col',
            isPicked && 'outline-2 -outline-offset-2 outline-primary',
          )}
        >
          <RecipePhoto recipe={recipe} ratio="square" className={cx(quiet && 'opacity-50')} />
          <span className="flex flex-col items-start gap-1 p-3">
            <span className={cx('font-bold wrap-anywhere', quiet && 'text-ink-muted')}>
              {recipe.name}
            </span>
            {isPicked && <span className="sr-only">{pickedWords(picked)}</span>}
            {protein !== undefined && <Chip>{protein}</Chip>}
            {!canAdd && (
              <span className="text-sm text-ink-muted">
                {recipe.deleted ? '(recipe removed)' : '(no longer fits this group)'}
              </span>
            )}
            {(locked || canAdd) && (
              <span className="text-sm text-ink-muted">{locked ? 'Already cooked' : hint}</span>
            )}
          </span>
        </Card>
      </button>

      {/* Present from the start, so only a change made on this screen pops in. */}
      <AnimatePresence initial={false}>
        {isPicked && (
          <motion.span
            key={picked}
            aria-hidden
            className="absolute top-2 right-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-primary px-1.5 text-sm font-extrabold text-on-primary shadow-card"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{
              scale: 1,
              opacity: 1,
              transition: { scale: springs.pop, opacity: { duration: 0.15 } },
            }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
          >
            {picked === 1 ? <Check className="size-4" strokeWidth={3} /> : `×${picked}`}
          </motion.span>
        )}
      </AnimatePresence>
      {isPicked && (
        <span className="absolute top-1.5 left-1.5">
          <IconButton
            icon={Minus}
            variant="secondary"
            aria-label={`Take one ${recipe.name} off`}
            disabled={locked}
            onClick={takeOff}
            className="shadow-card"
          />
        </span>
      )}
    </li>
  )
}
