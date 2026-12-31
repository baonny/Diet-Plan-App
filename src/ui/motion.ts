import type { Transition } from 'motion/react'

/*
 * Shared timing for everything the motion package animates. Simple state changes are done in
 * CSS instead (see the springs and utilities in src/index.css).
 *
 * Less motion: the app shell wraps everything in <MotionConfig reducedMotion="user">. When the
 * device asks for reduced motion, the package then stops animating position and size and still
 * animates opacity. So anything that enters or leaves fades as well as moves, and the fade is
 * given its own short time below: it is all that plays in that case.
 */

/** The same two springs as --ease-pop and --ease-settle in src/index.css. */
export const springs = {
  /** Taps and toggles. Comes to rest in about 570 ms. */
  pop: { type: 'spring', stiffness: 322, damping: 21.5, mass: 1 },
  /** Sheets and pickers. Comes to rest in about 660 ms. */
  settle: { type: 'spring', stiffness: 247, damping: 20.4, mass: 1 },
} satisfies Record<string, Transition>

const fade: Transition = { duration: 0.15, ease: 'easeOut' }

/** Coming in eases out, leaving eases in and takes about two thirds of the time. */
export const transitions = {
  sheetIn: { y: springs.settle, opacity: fade },
  sheetOut: { duration: 0.2, ease: 'easeIn' },
  dialogIn: { duration: 0.2, ease: 'easeOut' },
  dialogOut: { duration: 0.13, ease: 'easeIn' },
  toastIn: { duration: 0.3, ease: 'easeOut' },
  toastOut: { duration: 0.2, ease: 'easeIn' },
  /** A list row, and what sits under it, moving to a new place. No spring: over a long way it would overshoot. */
  rowMove: { duration: 0.3, ease: 'easeInOut' },
} satisfies Record<string, Transition>
