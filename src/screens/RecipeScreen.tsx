import { Check, Copy, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useDispatch, useDoc } from '../app/store'
import { useToday } from '../app/today'
import { recipeFeeling } from '../core/diary'
import { cookedDays, lastCookedHint, markCooked } from '../core/dishes'
import { removeRecipe, removeRecipeForGood, restoreRecipe } from '../core/recipes'
import type { Id } from '../core/types'
import { Banner } from '../ui/Banner'
import { Button } from '../ui/Button'
import { ButtonLink } from '../ui/ButtonLink'
import { Checkbox } from '../ui/Checkbox'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { IconButton } from '../ui/IconButton'
import { PageHeader } from '../ui/PageHeader'
import { Section } from '../ui/Section'
import { useToast } from '../ui/useToast'
import { AddToPlan } from './recipes/AddToPlan'
import { CookedHistory } from './recipes/CookedHistory'
import { Ingredients } from './recipes/Ingredients'
import { RecipeLink } from './recipes/RecipeLink'
import { RecipeNotFound } from './recipes/RecipeNotFound'
import { findRecipe, linkHost, waitingDishes } from './recipes/selectors'
import { Steps } from './recipes/Steps'
import { useFocusAfterRender } from './recipes/useFocusAfterRender'
import { useKeepScreenOn } from './recipes/useKeepScreenOn'
import { RECIPE_GONE_FOR_GOOD, feelingLine } from './recipes/words'
import { backFrom, recipeEditPath } from './shared/cameFrom'
import { ProteinChips } from './shared/ProteinChips'
import { RecipePhoto } from './shared/RecipePhoto'

/** One recipe, to read and to cook from. */
export function RecipeScreen() {
  const { recipeId } = useParams()
  const [searchParams] = useSearchParams()
  const doc = useDoc()
  const today = useToday()
  const dispatch = useDispatch()
  const toast = useToast()
  const navigate = useNavigate()
  const focusAfterRender = useFocusAfterRender()
  const screen = useKeepScreenOn()
  const editLinkId = useId()
  const cookedButtonId = useId()
  const [askingForGood, setAskingForGood] = useState(false)

  const recipe = findRecipe(doc, recipeId)
  if (recipe === undefined) return <RecipeNotFound />
  const { id, name, link, notes } = recipe
  // Null for a link that is no web address: that is never offered to open.
  const host = link === null ? null : linkHost(link)
  // Back leads to the screen the recipe was opened from.
  const from = searchParams.get('from')
  const back = backFrom(from)
  const waiting = waitingDishes(doc, id, today)
  const [waitingDish] = waiting
  const feeling = feelingLine(recipeFeeling(doc, id))

  function remove() {
    const undo = dispatch(removeRecipe(id))
    toast({ message: `${name} removed`, action: { label: 'Undo', onAction: undo } })
    void navigate(back.to)
  }

  function restore() {
    // The banner goes and takes its button along: the focus moves to Edit, which comes back.
    focusAfterRender(editLinkId)
    const undo = dispatch(restoreRecipe(id))
    toast({
      message: `${name} is back`,
      tone: 'success',
      action: { label: 'Undo', onAction: undo },
    })
  }

  function removeForGood() {
    // Left at once, before the recipe goes: this page has nothing to show for one that is gone.
    void navigate(back.to, { flushSync: true })
    dispatch(removeRecipeForGood(id))
    toast({ message: `${name} is gone for good` })
  }

  function cook(dishId: Id) {
    // The button goes with the last dish that waited: the focus moves to Edit.
    focusAfterRender(waiting.length > 1 ? cookedButtonId : editLinkId)
    const undo = dispatch(markCooked(dishId))
    toast({
      message: `${name} marked as cooked`,
      tone: 'success',
      action: { label: 'Undo', onAction: undo },
    })
  }

  return (
    // A name, an ingredient or a step can be one very long word: it breaks instead of running
    // under the buttons or off the screen.
    <div className="wrap-anywhere">
      <PageHeader
        title={name}
        back={back}
        actions={
          recipe.deleted ? undefined : (
            <>
              <ButtonLink id={editLinkId} variant="secondary" to={recipeEditPath(id, from)}>
                Edit
              </ButtonLink>
              <IconButton icon={Trash2} aria-label={`Remove ${name}`} onClick={remove} />
            </>
          )
        }
      />

      {recipe.deleted && (
        <Banner
          tone="warning"
          className="mb-4"
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={restore}>
                Restore
              </Button>
              <Button variant="ghost-danger" onClick={() => setAskingForGood(true)}>
                Remove for good
              </Button>
            </div>
          }
        >
          This recipe was removed.
        </Banner>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <div className="flex flex-col gap-4">
          {recipe.photoId !== null && (
            <RecipePhoto recipe={recipe} alt={`Photo of ${name}`} className="rounded-card" />
          )}
          <ProteinChips recipe={recipe} />
          <div>
            <p className="text-ink-muted">{lastCookedHint(doc, id, today)}</p>
            <CookedHistory days={cookedDays(doc, id)} today={today} />
            {feeling !== null && <p className="text-ink-muted">{feeling}</p>}
          </div>
          {!recipe.deleted && (
            <div className="flex flex-wrap gap-2">
              <AddToPlan recipe={recipe} />
              <ButtonLink
                variant="ghost"
                icon={Copy}
                to={`/recipes/new?copy=${encodeURIComponent(id)}`}
              >
                Make a copy
              </ButtonLink>
            </div>
          )}
          {link !== null && host !== null && <RecipeLink link={link} host={host} />}
          {notes !== undefined && (
            <Section title="Notes">
              <p className="whitespace-pre-line">{notes}</p>
            </Section>
          )}
          <div>
            {screen.supported && (
              <Checkbox checked={screen.on} onChange={(event) => screen.set(event.target.checked)}>
                Keep the screen on while I cook
              </Checkbox>
            )}
            {screen.failed && (
              <p role="status" className="text-sm text-ink-muted">
                This device can't keep the screen on right now.
              </p>
            )}
            {recipe.ingredients.length + recipe.steps.length > 0 && (
              <p className="text-sm text-ink-muted">Tap an ingredient or a step to cross it off.</p>
            )}
          </div>
          <Ingredients ingredients={recipe.ingredients} />
        </div>
        <div className="flex flex-col gap-4">
          <Steps steps={recipe.steps} hasLink={host !== null} />
          {waitingDish !== undefined && (
            <Button
              id={cookedButtonId}
              icon={Check}
              className="self-start"
              onClick={() => cook(waitingDish.id)}
            >
              Mark as cooked
            </Button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={askingForGood}
        title={`Remove ${name} for good?`}
        confirmLabel="Remove for good"
        destructive
        onConfirm={removeForGood}
        onCancel={() => setAskingForGood(false)}
      >
        <p>This can't be undone. {RECIPE_GONE_FOR_GOOD}</p>
      </ConfirmDialog>
    </div>
  )
}
