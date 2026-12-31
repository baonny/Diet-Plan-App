import type { Transition } from 'motion/react'

/** How a row, and the blocks under it, move to a new place. Short, so it never holds a tap up. */
export const glide: Transition = { duration: 0.3, ease: 'easeInOut' }
