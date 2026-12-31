import { Fragment } from 'react'
import type { PlanProgress } from '../../core/plans'
import { progressParts } from './planWords'

/** "3 of 7 done · 4 to cook · 2 still to choose". A line only ever breaks between the parts. */
export function ProgressWords({ progress }: { progress: PlanProgress }) {
  return progressParts(progress).map((part, index) => (
    <Fragment key={part}>
      {index > 0 && ' · '}
      <span className="whitespace-nowrap">{part}</span>
    </Fragment>
  ))
}
