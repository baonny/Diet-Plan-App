import { SearchX } from 'lucide-react'
import { ButtonLink } from '../../ui/ButtonLink'
import { EmptyState } from '../../ui/EmptyState'
import { PageHeader } from '../../ui/PageHeader'

/** What the recipe page and the recipe form show for an address that names no recipe. */
export function RecipeNotFound() {
  return (
    <>
      <PageHeader title="Recipe" />
      <EmptyState
        icon={SearchX}
        title="Recipe not found"
        text="It may have been made on your other device and not arrived here yet."
        action={<ButtonLink to="/recipes">Back to recipes</ButtonLink>}
      />
    </>
  )
}
