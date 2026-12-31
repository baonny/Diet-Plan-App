import { useParams } from 'react-router'
import { useDoc } from '../app/store'
import { activeProteins } from '../core/proteins'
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
import { findRecipe } from './recipes/selectors'
import { useRecipeForm } from './recipes/useRecipeForm'

/** Adds a recipe, or changes the one named in the address. */
export function RecipeFormScreen() {
  const { recipeId } = useParams()
  const recipe = findRecipe(useDoc(), recipeId)

  if (recipeId !== undefined && recipe === undefined) return <RecipeNotFound />
  return <RecipeForm recipe={recipe} />
}

function RecipeForm({ recipe }: { recipe: Recipe | undefined }) {
  const doc = useDoc()
  const { draft, set, errors, fields, photo, ...form } = useRecipeForm(recipe)
  const proteins = activeProteins(doc)
  // A recipe keeps its main protein when that is removed, so it is still offered here.
  const savedMain = recipe === undefined ? undefined : doc.proteins[recipe.mainProteinId]
  const mainChoices = savedMain?.deleted ? [...proteins, savedMain] : proteins

  return (
    <>
      <PageHeader
        title={recipe === undefined ? 'New recipe' : 'Edit recipe'}
        back={
          recipe === undefined
            ? { to: '/recipes', label: 'Recipes' }
            : { to: `/recipes/${recipe.id}`, label: recipe.name }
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
          choices={proteins.filter((protein) => protein.id !== draft.mainProteinId)}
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
