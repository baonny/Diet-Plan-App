import { useId, type ReactNode, type Ref } from 'react'

interface StepSectionProps {
  title: string
  /** Given to the first heading of a step, which takes the focus when the step opens. */
  headingRef?: Ref<HTMLHeadingElement>
  children: ReactNode
}

/** A part of a setup step under its own heading. Like Section, but its heading can be focused. */
export function StepSection({ title, headingRef, children }: StepSectionProps) {
  const titleId = useId()

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <h2
        id={titleId}
        ref={headingRef}
        tabIndex={headingRef === undefined ? undefined : -1}
        // As wide as its words plus a little room, so the focus ring sits neatly around them.
        className="-mx-2 flex min-h-11 w-fit items-center rounded-control px-2 text-lg font-extrabold"
      >
        {title}
      </h2>
      {children}
    </section>
  )
}
