import type { ReactNode } from 'react'

/** A part of the screen a jump button leads to. `id` is the id the button is given. */
export function JumpTarget({ id, children }: { id: string; children: ReactNode }) {
  return (
    // It takes the focus on a jump, so the keyboard and a screen reader carry on from here.
    <div id={id} tabIndex={-1} className="scroll-mt-4 outline-none">
      {children}
    </div>
  )
}

function jumpTo(id: string) {
  const target = document.getElementById(id)
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
  target?.focus({ preventScroll: true })
}

interface JumpButtonsProps {
  /** Names the row for screen readers, for example "Jump to a protein". */
  label: string
  /** Where each button leads: the id of a JumpTarget, and the words on the button. */
  targets: { id: string; name: string }[]
}

/**
 * A row of buttons that each bring a part of a long screen into view. "Jump to" stands before
 * them, so they are not taken for filters.
 */
export function JumpButtons({ label, targets }: JumpButtonsProps) {
  return (
    <nav aria-label={label}>
      <ul role="list" className="flex flex-wrap items-center gap-2">
        {/* Not read out: the row's own name already says it. */}
        <li aria-hidden className="text-sm font-bold text-ink-muted">
          Jump to
        </li>
        {targets.map(({ id, name }) => (
          <li key={id} className="min-w-0">
            <button
              type="button"
              onClick={() => jumpTo(id)}
              className="pressable inline-flex min-h-11 max-w-full items-center rounded-full bg-surface px-4 font-bold text-ink inset-ring-[1.5px] inset-ring-edge"
            >
              <span className="truncate">{name}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
