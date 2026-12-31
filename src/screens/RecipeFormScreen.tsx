import { useParams, useSearchParams } from 'react-router'
import { useDoc } from '../app/store'
import type { Recipe } from '../core/types'
import { BottomBar } from '../ui/BottomBar'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { PageHeader } from '../ui/PageHeader'
import { TextArea } from '../ui/TextArea'
import { TextField } from '../ui/TextField'
import { IngredientsField } from './recipes/IngredientsField'
import { PhotoField } from './recipes/PhotoField'
import { AlsoContainsField, MainProteinField } from './recipes/ProteinFields'
import { RecipeNotFound } from './recipes/RecipeNotFound'
import { findRecipe, proteinChoices } from './recipes/selectors'
import { useRecipeForm } from './recipes/useRecipeForm'
import { recipePath } from './shared/cameFrom'

/**
 * Adds a recipe, or changes the one named in the address. A new recipe starts as a copy of
 * the one the address names with "?copy=".
 */
export function RecipeFormScreen() {
  const { recipeId } = useParams()
  const [searchParams] = useSearchParams()
  const doc = useDoc()
  const recipe = findRecipe(doc, recipeId)

  if (recipeId !== undefined && recipe === undefined) return <RecipeNotFound />
  return <RecipeForm recipe={recipe} copyOf={findRecipe(doc, searchParams.get('copy'))} />
}

function RecipeForm({
  recipe,
  copyOf,
}: {
  recipe: Recipe | undefined
  copyOf: Recipe | undefined
}) {
  const doc = useDoc()
  const [searchParams] = useSearchParams()
  const { draft, set, errors, fields, photo, ...form } = useRecipeForm(recipe, copyOf)
  // The recipe the form was filled in from: the one being changed, or the one being copied.
  const source = recipe ?? copyOf
  // A recipe keeps its proteins when they are removed, so those are still offered here.
  const mainChoices = proteinChoices(doc, source === undefined ? [] : [source.mainProteinId])
  const otherChoices = proteinChoices(doc, source?.otherProteinIds ?? [])

  return (
    <>
      <PageHeader
        title={recipe === undefined ? 'New recipe' : 'Edit recipe'}
        back={
          source === undefined
            ? { to: '/recipes', label: 'Recipes' }
            : { to: recipePath(source.id, searchParams.get('from')), label: source.name }
        }
      />

      <div className="flex max-w-160 flex-col gap-6 pb-16 lg:pb-0">
        <TextField
          ref={fields.name}
          label="Name"
          maxLength={80}
          autoComplete="off"
          value={draft.name}
          error={errors.name}
          onChange={(event) => set({ name: event.target.value })}
        />
        <MainProteinField
          ref={fields.mainProteinId}
          choices={mainChoices}
          value={draft.mainProteinId}
          error={errors.mainProteinId}
          onChange={(mainProteinId) => set({ mainProteinId })}
        />
        <AlsoContainsField
          choices={otherChoices.filter((protein) => protein.id !== draft.mainProteinId)}
          value={draft.otherProteinIds}
          onChange={(otherProteinIds) => set({ otherProteinIds })}
        />
        <PhotoField
          savedPhotoId={draft.photoId}
          chosenUrl={photo.chosen?.url ?? null}
          error={photo.error}
          onChoose={photo.choose}
          onRemove={form.removePhoto}
        />
        <TextField
          ref={fields.link}
          label="Link (optional)"
          hint="A video or web page for this dish."
          type="url"
          inputMode="url"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={500}
          value={draft.link}
          error={errors.link}
          onChange={(event) => set({ link: event.target.value })}
        />
        <IngredientsField rows={draft.ingredients} onChange={form.changeIngredients} />
        <TextArea
          label="Steps (optional)"
          hint="One step per line."
          rows={6}
          value={draft.steps.join('\n')}
          onChange={(event) => set({ steps: event.target.value.split('\n') })}
        />
        <TextArea
          label="Notes (optional)"
          hint="Anything to remember for next time."
          rows={3}
          maxLength={2000}
          value={draft.notes}
          onChange={(event) => set({ notes: event.target.value })}
        />

        <BottomBar endsContentOnDesktop>
          <Button
            className="w-full max-w-160 lg:w-auto"
            loading={form.saving}
            onClick={() => void form.save()}
          >
            Save recipe
          </Button>
        </BottomBar>
      </div>

      <ConfirmDialog
        open={form.askingToLeave}
        title="Discard your changes?"
        cancelLabel="Keep editing"
        confirmLabel="Discard changes"
        destructive
        onCancel={form.keepEditing}
        onConfirm={form.discardChanges}
      >
        What you changed in this recipe has not been saved.
      </ConfirmDialog>
    </>
  )
}
