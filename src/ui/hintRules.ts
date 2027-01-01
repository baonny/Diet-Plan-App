/*
 * The rules of a hint that need no browser: when it shows and goes, and where it is placed.
 * src/ui/Hint.tsx feeds these what the pointer, the finger and the keyboard do.
 */

/** How long the pointer rests on a control before its hint shows, in ms. */
export const HOVER_DELAY = 300
/** How long a finger holds a control before its hint shows, in ms. */
export const PRESS_DELAY = 500
/** How long the hint stays once the finger has lifted, in ms. */
export const LINGER = 1500
/** The gap between a control and its hint, in px. */
export const HINT_GAP = 8
/** How far a finger may drift and still be holding, in px. Further than this is a scroll. */
const PRESS_DRIFT = 10

export interface Point {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

export interface Box extends Size {
  left: number
  top: number
}

/** What brings a hint up: the pointer resting on the control, the keyboard focus, or a held finger. */
type Cause = 'hover' | 'focus' | 'press'

export type HintState =
  | { is: 'hidden' }
  /** The pointer rests on the control, or a finger holds it at `from`: the hint shows after a wait. */
  | { is: 'waiting'; cause: 'hover' }
  | { is: 'waiting'; cause: 'press'; from: Point }
  | { is: 'shown'; cause: Cause }
  /** Still showing after the finger that held the control has lifted. It goes after a wait. */
  | { is: 'leaving' }

export type HintEvent =
  | { type: 'enter' | 'leave' | 'up' | 'blur' | 'timeout' | 'dismiss' }
  | { type: 'down'; touch: false }
  | { type: 'down'; touch: true; at: Point }
  | { type: 'move'; at: Point }
  | { type: 'focus'; byKeyboard: boolean }

export const HIDDEN: HintState = { is: 'hidden' }

/**
 * What a hint does next. `enter` and `leave` are the mouse; `up` and `move` are a finger, and
 * `up` is also a touch the browser took over to scroll; `dismiss` puts the hint away at once.
 * Returns the state it was given when nothing changes.
 */
export function nextHint(state: HintState, event: HintEvent): HintState {
  const pressing = state.is === 'waiting' && state.cause === 'press'
  const shownBy = state.is === 'shown' ? state.cause : undefined

  switch (event.type) {
    case 'enter':
      return state.is === 'hidden' ? { is: 'waiting', cause: 'hover' } : state
    case 'leave':
      return shownBy === 'hover' || (state.is === 'waiting' && !pressing) ? HIDDEN : state
    case 'down':
      // A click with the mouse puts the hint away: the person knows what they are pressing.
      return event.touch ? { is: 'waiting', cause: 'press', from: event.at } : HIDDEN
    case 'move':
      // The finger is scrolling the page, not holding the control.
      return pressing && hasDrifted(state.from, event.at) ? HIDDEN : state
    case 'up':
      if (pressing) return HIDDEN
      return shownBy === 'press' ? { is: 'leaving' } : state
    case 'focus':
      // Only the keyboard: a sheet that opens after a tap also moves the focus.
      return event.byKeyboard ? { is: 'shown', cause: 'focus' } : state
    case 'blur':
      return shownBy === 'focus' ? HIDDEN : state
    case 'timeout':
      if (state.is === 'waiting') return { is: 'shown', cause: state.cause }
      return state.is === 'leaving' ? HIDDEN : state
    case 'dismiss':
      return HIDDEN
  }
}

/** How long the state lasts before it times out, in ms. null for a state that waits for the person. */
export function hintWait(state: HintState): number | null {
  if (state.is === 'leaving') return LINGER
  if (state.is !== 'waiting') return null
  return state.cause === 'hover' ? HOVER_DELAY : PRESS_DELAY
}

export function isHintVisible(state: HintState): boolean {
  return state.is === 'shown' || state.is === 'leaving'
}

/**
 * True once a held finger has brought the hint up. The click that follows such a hold is not
 * passed on to the control: the person asked what it does, not for it to be done.
 */
export function wasHeld(state: HintState): boolean {
  return state.is === 'leaving' || (state.is === 'shown' && state.cause === 'press')
}

/** True while a finger is on the control: the browser's own long-press menu stays away. */
export function isFingerDown(state: HintState): boolean {
  return (state.is === 'waiting' || state.is === 'shown') && state.cause === 'press'
}

/** True when a finger that went down at `from` has moved too far to still be holding. */
export function hasDrifted(from: Point, to: Point): boolean {
  return Math.hypot(to.x - from.x, to.y - from.y) > PRESS_DRIFT
}

/**
 * Where a hint goes, as its top left corner: centred above its control, or below it when only
 * there is room, and moved sideways just enough to stay inside `area`. It never lies over the
 * control.
 */
export function placeHint(control: Box, hint: Size, area: Box, gap = HINT_GAP): Point {
  const above = control.top - gap - hint.height
  const below = control.top + control.height + gap
  const fitsAbove = above >= area.top
  const fitsBelow = below + hint.height <= area.top + area.height
  const centred = control.left + control.width / 2 - hint.width / 2
  const furthestRight = area.left + area.width - hint.width

  return {
    // A hint wider than the area starts at its left edge.
    x: Math.max(area.left, Math.min(centred, furthestRight)),
    y: fitsAbove || !fitsBelow ? above : below,
  }
}
