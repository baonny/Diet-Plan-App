import type { ComponentProps } from 'react'

/** A list without bullets. The role keeps it a list for VoiceOver, which drops one without. */
export function PlainList(props: ComponentProps<'ul'>) {
  return <ul role="list" {...props} />
}
