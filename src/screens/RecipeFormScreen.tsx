import { useParams } from 'react-router'
import { PageHeader } from '../ui/PageHeader'

/** Adds a recipe, or changes the one named in the address. */
export function RecipeFormScreen() {
  const { recipeId } = useParams()

  return (
    <>
      <PageHeader title={recipeId === undefined ? 'New recipe' : 'Edit recipe'} />
      <p className="text-ink-muted">The form for a recipe will be shown here.</p>
    </>
  )
}
