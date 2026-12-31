import { X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { cx } from './cx'
import { IconButton } from './IconButton'
import { transitions } from './motion'

export interface SheetProps {
  open: boolean
  /** Called when the person asks to close it: Esc, a tap outside, or the close button. */
  onClose: () => void
  title: string
  /** Put `data-autofocus` on the control inside that should have the focus when it opens. */
  children: ReactNode
  /** Buttons that stay in view at the bottom edge. */
  footer?: ReactNode
}

// A sheet that rises from the bottom edge on phones, a centred dialog from 768px wide.
const WIDE_SCREEN = '(min-width: 48rem)'

function onWideScreenChange(notify: () => void) {
  const media = window.matchMedia(WIDE_SCREEN)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

function isWideScreen(): boolean {
  return window.matchMedia(WIDE_SCREEN).matches
}

const shapes = {
  sheet: {
    // The strip under the panel (after:) fills the gap when the spring lifts it a little too far.
    panel:
      'mt-auto w-full rounded-t-sheet pb-[env(safe-area-inset-bottom)] after:absolute after:inset-x-0 after:-bottom-8 after:h-9 after:bg-surface',
    hidden: { y: '100%', opacity: 0 },
    enter: transitions.sheetIn,
    exit: transitions.sheetOut,
  },
  dialog: {
    panel: 'm-auto w-[min(30rem,100%-2rem)] rounded-card',
    hidden: { scale: 0.96, opacity: 0 },
    enter: transitions.dialogIn,
    exit: transitions.dialogOut,
  },
}

/**
 * A panel over the page for one short task. While it is open the page behind cannot be used
 * or scrolled, Tab stays inside it, and closing it gives the focus back to what opened it.
 */
export function Sheet({ open, onClose, title, children, footer }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const wide = useSyncExternalStore(onWideScreenChange, isWideScreen)
  const shape = wide ? shapes.dialog : shapes.sheet

  useLayoutEffect(() => {
    const element = dialog.current
    if (!open || element === null || element.open) return
    element.showModal()
    // The browser starts the focus on the first control, which is the close button.
    // React's autoFocus cannot change that: it runs before the dialog is showing.
    element.querySelector<HTMLElement>('[data-autofocus]')?.focus()
  }, [open])

  return (
    <dialog
      ref={dialog}
      aria-modal="true"
      aria-labelledby={titleId}
      // Esc: run the closing animation instead of vanishing at once.
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      // The browser can still close it on its own (Esc pressed twice): keep `open` in step.
      onClose={() => {
        if (open) onClose()
      }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-clip bg-transparent p-0 text-ink outline-none backdrop:bg-transparent open:flex"
    >
      {/* Closing the dialog once the panel has gone gives the focus back to what opened it. */}
      <AnimatePresence onExitComplete={() => dialog.current?.close()}>
        {open && (
          <motion.div
            key="scrim"
            onClick={onClose}
            className="absolute inset-0 bg-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: shape.enter }}
            exit={{ opacity: 0, transition: shape.exit }}
          />
        )}
        {open && (
          <motion.div
            key="panel"
            className={cx(
              'relative flex max-h-[85dvh] flex-col bg-surface shadow-overlay',
              shape.panel,
            )}
            initial={shape.hidden}
            animate={{ y: 0, scale: 1, opacity: 1, transition: shape.enter }}
            exit={{ ...shape.hidden, transition: shape.exit }}
          >
            <header className="flex items-center gap-2 pt-2 pr-2 pl-5">
              <h2
                id={titleId}
                className="min-w-0 flex-1 text-xl font-extrabold text-balance wrap-anywhere"
              >
                {title}
              </h2>
              <IconButton icon={X} aria-label="Close" onClick={onClose} />
            </header>
            {/* The padding at the top leaves room for the focus ring of the first control. */}
            <div className="overflow-y-auto overscroll-contain px-5 pt-2 pb-5">{children}</div>
            {footer !== undefined && (
              <footer className="border-t border-line px-5 py-4">{footer}</footer>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </dialog>
  )
}
