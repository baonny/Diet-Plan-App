import { Trash2 } from 'lucide-react'
import { useId } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useDispatch, useDoc } from '../app/store'
import { useToday } from '../app/today'
import { lastCookedHint } from '../core/dishes'
import { removeRecipe, restoreRecipe } from '../core/recipes'
import type { Ingredient } from '../core/types'
import { Banner } from '../ui/Banner'
import { Button } from '../ui/Button'
import { ButtonLink } from '../ui/ButtonLink'
import { Card } from '../ui/Card'
import { IconButton } from '../ui/IconButton'
import { PageHeader } from '../ui/PageHeader'
import { Section } from '../ui/Section'
import { useToast } from '../ui/useToast'
import { PlainList } from './recipes/PlainList'
import { RecipeLink } from './recipes/RecipeLink'
import { RecipeNotFound } from './recipes/RecipeNotFound'
import { findRecipe, linkHost } from './recipes/selectors'
import { useFocusAfterRender } from './recipes/useFocusAfterRender'
import { ProteinChips } from './shared/ProteinChips'
import { RecipePhoto } from './shared/RecipePhoto'

/** One recipe, to read and to cook from. */
export function RecipeScreen() {
  const { recipeId } = useParams()
  const doc = useDoc()
  const today = useToday()
  const dispatch = useDispatch()
  const toast = useToast()
  const navigate = useNavigate()
  const focusAfterRender = useFocusAfterRender()
  const editLinkId = useId()

  const recipe = findRecipe(doc, recipeId)
  if (recipe === undefined) return <RecipeNotFound />
  const { id, name, link } = recipe
  // Null for a link that is no web address: that is never offered to open.
  const host = link === null ? null : linkHost(link)

  function remove() {
    const undo = dispatch(removeRecipe(id))
    toast({ message: `${name} removed`, action: { label: 'Undo', onAction: undo } })
    void navigate('/recipes')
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

  return (
    // A name, an ingredient or a step can be one very long word: it breaks instead of running
    // under the buttons or off the screen.
    <div className="wrap-anywhere">
      <PageHeader
        title={name}
        back={{ to: '/recipes', label: 'Recipes' }}
        actions={
          recipe.deleted ? undefined : (
            <>
              <ButtonLink id={editLinkId} variant="secondary" to={`/recipes/${id}/edit`}>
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
            <Button variant="secondary" onClick={restore}>
              Restore
            </Button>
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
          <p className="text-ink-muted">{lastCookedHint(doc, id, today)}</p>
          {link !== null && host !== null && <RecipeLink link={link} host={host} />}
          <Ingredients ingredients={recipe.ingredients} />
        </div>
        <Steps steps={recipe.steps} hasLink={host !== null} />
      </div>
    </div>
  )
}

function Ingredients({ ingredients }: { ingredients: Ingredient[] }) {
  return (
    <Section title="Ingredients" count={ingredients.length}>
      {ingredients.length === 0 ? (
        <p className="text-ink-muted">No ingredients listed.</p>
      ) : (
        <Card className="py-1.5">
          <PlainList className="divide-y divide-line">
            {ingredients.map(({ amount, name }, index) => (
              <li key={index} className="py-2.5">
                {amount !== null && <strong className="font-extrabold">{amount} </strong>}
                {name}
              </li>
            ))}
          </PlainList>
        </Card>
      )}
    </Section>
  )
}

function Steps({ steps, hasLink }: { steps: string[]; hasLink: boolean }) {
  return (
    <Section title="Steps">
      {steps.length === 0 ? (
        <p className="text-ink-muted">
          No steps written down.{hasLink && ' Open the link for the method.'}
        </p>
      ) : (
        <ol className="list-decimal space-y-3 pl-8 text-lg marker:font-extrabold marker:text-primary">
          {steps.map((step, index) => (
            <li key={index} className="pl-1">
              {step}
            </li>
          ))}
        </ol>
      )}
    </Section>
  )
}
