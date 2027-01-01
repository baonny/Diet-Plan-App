import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  HIDDEN,
  hintWait,
  isFingerDown,
  isHintVisible,
  nextHint,
  placeHint,
  wasHeld,
  type HintEvent,
} from './hintRules'

/** What the control inside a Hint must be given, so the hint knows when to show. */
export interface HintTarget {
  'data-hint': ''
  onPointerEnter: (event: PointerEvent<HTMLElement>) => void
  onPointerLeave: (event: PointerEvent<HTMLElement>) => void
  onPointerDown: (event: PointerEvent<HTMLElement>) => void
  onPointerMove: (event: PointerEvent<HTMLElement>) => void
  onPointerUp: (event: PointerEvent<HTMLElement>) => void
  onPointerCancel: () => void
  onFocus: (event: FocusEvent<HTMLElement>) => void
  onBlur: () => void
  onContextMenu: (event: MouseEvent<HTMLElement>) => void
  onClickCapture: (event: MouseEvent<HTMLElement>) => void
}

export interface HintProps {
  /** The control's name, in the words a screen reader says for it. */
  text: string
  children: (target: HintTarget) => ReactNode
}

// True while the keyboard was used last. Only then does the focus bring up a hint.
let keyboardLast = false
let watchingInput = false

function watchInput() {
  if (watchingInput) return
  watchingInput = true
  document.addEventListener('keydown', () => (keyboardLast = true), true)
  document.addEventListener('pointerdown', () => (keyboardLast = false), true)
}

/** The hint that is showing, so that it goes when another one comes up. */
let showing: Dispatch<HintEvent> | undefined

/** The part of the screen a hint may use: all of `layer` but its padding. */
function areaOf(layer: HTMLElement) {
  const style = getComputedStyle(layer)
  const left = parseFloat(style.paddingLeft)
  const top = parseFloat(style.paddingTop)
  return {
    left,
    top,
    width: layer.clientWidth - left - parseFloat(style.paddingRight),
    height: layer.clientHeight - top - parseFloat(style.paddingBottom),
  }
}

/**
 * Shows the name of a control that has no visible words, in a small bubble beside it: when the
 * pointer rests on it, when the keyboard focus reaches it, and on a phone when a finger holds
 * it. A tap still works as always; only a hold that brought the hint up does not also press
 * the control. The bubble cannot be touched, stays on the screen and goes away by itself.
 *
 * Screen readers are not told: they already say the control's name, which is the same words.
 * IconButton does this by itself. Use Hint for any other control that shows only an icon.
 */
export function Hint({ text, children }: HintProps) {
  const [state, dispatch] = useReducer(nextHint, HIDDEN)
  const [control, setControl] = useState<HTMLElement | null>(null)
  const bubble = useRef<HTMLSpanElement>(null)
  const visible = isHintVisible(state) && control !== null

  useEffect(watchInput, [])

  // The waits: before the hint shows, and before it goes once the finger has lifted.
  useEffect(() => {
    const wait = hintWait(state)
    if (wait === null) return
    const timer = setTimeout(() => dispatch({ type: 'timeout' }), wait)
    return () => clearTimeout(timer)
  }, [state])

  // The bubble follows its control, which may be sliding into place or scrolling with the page.
  useLayoutEffect(() => {
    const element = bubble.current
    const layer = element?.parentElement
    if (!visible || !element || !layer) return
    const dismiss = () => dispatch({ type: 'dismiss' })
    if (showing !== dispatch) showing?.({ type: 'dismiss' })
    showing = dispatch

    let frame = 0
    const follow = () => {
      if (!control.isConnected) return dismiss()
      const { x, y } = placeHint(
        control.getBoundingClientRect(),
        { width: element.offsetWidth, height: element.offsetHeight },
        areaOf(layer),
      )
      element.style.translate = `${Math.round(x)}px ${Math.round(y)}px`
      frame = requestAnimationFrame(follow)
    }
    follow()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss()
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKey, true)
      if (showing === dispatch) showing = undefined
    }
  }, [visible, control, text])

  const target: HintTarget = {
    'data-hint': '',
    onPointerEnter: (event) => {
      if (event.pointerType === 'touch') return
      setControl(event.currentTarget)
      dispatch({ type: 'enter' })
    },
    // A finger has no hover: for a touch, leaving is the finger lifting.
    onPointerLeave: (event) => dispatch({ type: event.pointerType === 'touch' ? 'up' : 'leave' }),
    onPointerDown: (event) => {
      setControl(event.currentTarget)
      dispatch(
        event.pointerType === 'touch'
          ? { type: 'down', touch: true, at: { x: event.clientX, y: event.clientY } }
          : { type: 'down', touch: false },
      )
    },
    onPointerMove: (event) => {
      if (isFingerDown(state))
        dispatch({ type: 'move', at: { x: event.clientX, y: event.clientY } })
    },
    onPointerUp: (event) => {
      if (event.pointerType === 'touch') dispatch({ type: 'up' })
    },
    // The browser took the touch over, to scroll the page.
    onPointerCancel: () => dispatch({ type: 'up' }),
    onFocus: (event) => {
      setControl(event.currentTarget)
      dispatch({
        type: 'focus',
        byKeyboard: keyboardLast && event.target.matches(':focus-visible'),
      })
    },
    onBlur: () => dispatch({ type: 'blur' }),
    // A held finger asks for the hint, not for the browser's own menu.
    onContextMenu: (event) => {
      if (isFingerDown(state) || wasHeld(state)) event.preventDefault()
    },
    // The click that ends a hold is not passed on: the person asked what the control does.
    onClickCapture: (event) => {
      if (!wasHeld(state)) return
      event.preventDefault()
      event.stopPropagation()
    },
  }

  return (
    <>
      {children(target)}
      {visible &&
        createPortal(
          // The padding keeps the bubble off the screen's edges and out from under a phone's
          // status bar. Inside an open sheet the layer is part of the sheet, or it would lie
          // behind it.
          <span
            aria-hidden
            className="pointer-events-none fixed inset-0 z-50 overflow-clip pt-[calc(env(safe-area-inset-top)+0.5rem)] pr-[calc(env(safe-area-inset-right)+0.5rem)] pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pl-[calc(env(safe-area-inset-left)+0.5rem)]"
          >
            <span
              ref={bubble}
              className="absolute top-0 left-0 w-max max-w-64 rounded-control bg-inverse px-2.5 py-1.5 text-center text-sm leading-snug font-bold text-balance wrap-anywhere text-on-inverse shadow-raised select-none motion-safe:animate-hint"
            >
              {text}
            </span>
          </span>,
          control.closest('dialog') ?? document.body,
        )}
    </>
  )
}
