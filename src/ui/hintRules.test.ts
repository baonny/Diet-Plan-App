import { describe, expect, test } from 'vitest'
import {
  hasDrifted,
  HIDDEN,
  hintWait,
  HOVER_DELAY,
  isFingerDown,
  isHintVisible,
  LINGER,
  nextHint,
  placeHint,
  PRESS_DELAY,
  wasHeld,
  type Box,
  type HintEvent,
  type HintState,
} from './hintRules'

/** The state a hint is in after everything in `events` has happened to it, in order. */
function after(...events: HintEvent[]): HintState {
  return events.reduce(nextHint, HIDDEN)
}

const enter: HintEvent = { type: 'enter' }
const leave: HintEvent = { type: 'leave' }
const click: HintEvent = { type: 'down', touch: false }
const touch: HintEvent = { type: 'down', touch: true, at: { x: 100, y: 100 } }
const lift: HintEvent = { type: 'up' }
const timeout: HintEvent = { type: 'timeout' }
const tabTo: HintEvent = { type: 'focus', byKeyboard: true }
const blur: HintEvent = { type: 'blur' }

describe('a hint under the mouse', () => {
  test('shows once the pointer has rested on the control', () => {
    expect(isHintVisible(after(enter))).toBe(false)
    expect(hintWait(after(enter))).toBe(HOVER_DELAY)
    expect(isHintVisible(after(enter, timeout))).toBe(true)
  })

  test('does not show when the pointer only passes over', () => {
    expect(after(enter, leave)).toBe(HIDDEN)
  })

  test('stays while the pointer rests, and goes when it leaves', () => {
    expect(hintWait(after(enter, timeout))).toBeNull()
    expect(after(enter, timeout, leave)).toBe(HIDDEN)
  })

  test('goes when the control is clicked, and the click goes through', () => {
    expect(after(enter, timeout, click)).toBe(HIDDEN)
    expect(wasHeld(after(enter, timeout, click))).toBe(false)
    // The pointer is still on the control: the hint stays away until it comes back.
    expect(hintWait(after(enter, click))).toBeNull()
  })
})

describe('a hint under the keyboard', () => {
  test('shows at once when the focus reaches the control, and goes when it moves on', () => {
    expect(isHintVisible(after(tabTo))).toBe(true)
    expect(after(tabTo, blur)).toBe(HIDDEN)
  })

  test('does not show for a focus the keyboard did not move', () => {
    expect(after({ type: 'focus', byKeyboard: false })).toBe(HIDDEN)
  })

  test('stays when the mouse crosses the focused control', () => {
    expect(isHintVisible(after(tabTo, enter, leave))).toBe(true)
  })

  test('lets the press of a key through', () => {
    expect(wasHeld(after(tabTo))).toBe(false)
  })

  test('goes when it is dismissed, as Esc does', () => {
    expect(after(tabTo, { type: 'dismiss' })).toBe(HIDDEN)
  })
})

describe('a hint under a finger', () => {
  test('stays away for a tap, and the tap goes through', () => {
    expect(isHintVisible(after(touch))).toBe(false)
    expect(after(touch, lift)).toBe(HIDDEN)
    expect(wasHeld(after(touch, lift))).toBe(false)
  })

  test('shows once the finger has held the control', () => {
    expect(hintWait(after(touch))).toBe(PRESS_DELAY)
    expect(isHintVisible(after(touch, timeout))).toBe(true)
  })

  test('stays for a while after the finger lifts, then goes by itself', () => {
    const lifted = after(touch, timeout, lift)
    expect(isHintVisible(lifted)).toBe(true)
    expect(hintWait(lifted)).toBe(LINGER)
    expect(nextHint(lifted, timeout)).toBe(HIDDEN)
  })

  test('does not press the control when a hold brought it up', () => {
    expect(wasHeld(after(touch, timeout))).toBe(true)
    expect(wasHeld(after(touch, timeout, lift))).toBe(true)
  })

  test('lets the next tap through, even while it is still showing', () => {
    expect(wasHeld(after(touch, timeout, lift, touch, lift))).toBe(false)
  })

  test('stays away when the finger scrolls the page instead', () => {
    const scrolled = after(touch, { type: 'move', at: { x: 100, y: 130 } })
    expect(scrolled).toBe(HIDDEN)
    expect(nextHint(scrolled, timeout)).toBe(HIDDEN)
  })

  test('still shows when the held finger shakes a little', () => {
    const shaken = after(touch, { type: 'move', at: { x: 103, y: 98 } }, timeout)
    expect(isHintVisible(shaken)).toBe(true)
  })

  test('keeps the browser\u2019s own menu away only while the finger is down', () => {
    expect(isFingerDown(after(touch))).toBe(true)
    expect(isFingerDown(after(touch, timeout))).toBe(true)
    expect(isFingerDown(after(touch, lift))).toBe(false)
    expect(isFingerDown(after(enter, timeout))).toBe(false)
  })
})

test('a state is handed back unchanged when nothing happens to it', () => {
  const waiting = after(touch)
  expect(nextHint(waiting, { type: 'move', at: { x: 101, y: 101 } })).toBe(waiting)
  expect(nextHint(waiting, blur)).toBe(waiting)
  const shown = after(enter, timeout)
  expect(nextHint(shown, enter)).toBe(shown)
  expect(nextHint(shown, lift)).toBe(shown)
  expect(nextHint(shown, timeout)).toBe(shown)
})

/** A phone screen, with 8px kept clear along every edge. */
const area: Box = { left: 8, top: 8, width: 374, height: 828 }
const hint = { width: 100, height: 32 }

/** Where the hint's box ends up for a control. */
function placed(control: Box, size = hint, within = area) {
  const { x, y } = placeHint(control, size, within)
  return { left: x, top: y, right: x + size.width, bottom: y + size.height }
}

describe('placeHint', () => {
  test('centres the hint above the control, a gap away', () => {
    const at = placed({ left: 150, top: 400, width: 44, height: 44 })
    expect(at).toEqual({ left: 122, top: 360, right: 222, bottom: 392 })
  })

  test('goes below a control that is too near the top', () => {
    const at = placed({ left: 150, top: 20, width: 44, height: 44 })
    expect(at.top).toBe(72)
  })

  test('stays above when it only just fits there', () => {
    expect(placed({ left: 150, top: 48, width: 44, height: 44 }).top).toBe(8)
    expect(placed({ left: 150, top: 47, width: 44, height: 44 }).top).toBe(99)
  })

  test('stays above when there is no room below either', () => {
    const short: Box = { left: 8, top: 8, width: 374, height: 60 }
    const at = placed({ left: 150, top: 20, width: 44, height: 44 }, hint, short)
    expect(at.bottom).toBe(12)
  })

  test('is pushed in from the right edge', () => {
    const at = placed({ left: 338, top: 400, width: 44, height: 44 })
    expect(at.right).toBe(382)
  })

  test('is pushed in from the left edge', () => {
    const at = placed({ left: 0, top: 400, width: 44, height: 44 })
    expect(at.left).toBe(8)
  })

  test('starts at the left edge when it is wider than the area', () => {
    const at = placed({ left: 300, top: 400, width: 44, height: 44 }, { width: 500, height: 32 })
    expect(at.left).toBe(8)
  })

  test('never lies over the control, wherever the control is', () => {
    for (const top of [0, 30, 48, 200, 780, 800]) {
      for (const left of [0, 160, 346]) {
        const control = { left, top, width: 44, height: 44 }
        const at = placed(control)
        const clear = at.bottom <= control.top || at.top >= control.top + control.height
        expect(clear, `control at ${left}, ${top}`).toBe(true)
      }
    }
  })

  test('keeps clear of an area that starts lower, such as under a phone\u2019s status bar', () => {
    const underBar: Box = { left: 8, top: 55, width: 374, height: 781 }
    const at = placed({ left: 330, top: 63, width: 44, height: 44 }, hint, underBar)
    expect(at.top).toBe(115)
  })
})

describe('hasDrifted', () => {
  test('is false for a finger that holds still or shakes a little', () => {
    expect(hasDrifted({ x: 100, y: 100 }, { x: 100, y: 100 })).toBe(false)
    expect(hasDrifted({ x: 100, y: 100 }, { x: 106, y: 108 })).toBe(false)
  })

  test('is true for a finger that has started to scroll', () => {
    expect(hasDrifted({ x: 100, y: 100 }, { x: 100, y: 111 })).toBe(true)
    expect(hasDrifted({ x: 100, y: 100 }, { x: 92, y: 93 })).toBe(true)
  })
})
