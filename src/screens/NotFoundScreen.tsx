import { Compass } from 'lucide-react'
import { ButtonLink } from '../ui/ButtonLink'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'

export function NotFoundScreen() {
  return (
    <>
      <PageHeader title="Page not found" />
      <EmptyState
        icon={Compass}
        title="Nothing is cooking here"
        text="This address does not lead to a screen in Dinner Plan."
        action={<ButtonLink to="/">Go to your plan</ButtonLink>}
      />
    </>
  )
}
