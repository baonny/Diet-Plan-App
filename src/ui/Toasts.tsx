import { CircleCheck, CircleExclamationPoint, Info, X } from 'lucide-react'
import { AnimatePresence, motion, useIsPresent } from 'motion/react'
import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { cx } from './cx'
import { Hint } from './Hint'
import { springs, transitions } from './motion'
import { repeatsError } from './toastList'
import { ToastContext, type ToastOptions } from './useToast'

interface ToastItem extends ToastOptions {
  id: number
}

const tones = {
  info: { icon: Info, colour: 'text-inverse-primary' },
  success: { icon: CircleCheck, colour: 'text-inverse-accent' },
  error: { icon: CircleExclamationPoint, colour: 'text-inverse-danger' },
}

/** How many toasts show at once. Older ones wait out of sight behind them. */
const VISIBLE = 3

/** How long a toast stays, in ms. An error stays until it is closed. */
function lifetime(toast: ToastOptions): number | null {
  if (toast.tone === 'error') return null
  return toast.action === undefined ? 5000 : 8000
}

/**
 * Holds the toasts and shows them over whatever is inside it: bottom-centre above the tab bar
 * on phones, bottom-right on desktop, the newest in front, and always clear of a screen's
 * BottomBar. See useToast.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextId = useRef(0)

  const toast = useCallback((options: ToastOptions) => {
    const id = nextId.current++
    setToasts((current) =>
      repeatsError(current, options) ? current : [...current, { ...options, id }],
    )
  }, [])

  function dismiss(id: number) {
    setToasts((current) => current.filter((item) => item.id !== id))
  }

  return (
    <ToastContext value={toast}>
      {children}
      <div
        role="region"
        aria-label="Notifications"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--spacing-tab-bar)+env(safe-area-inset-bottom)+var(--bottom-bar,0px)+0.75rem)] z-40 mx-auto max-w-sm lg:right-6 lg:bottom-[calc(var(--bottom-bar,0px)+1.5rem)] lg:left-auto lg:mx-0 lg:w-full"
      >
        <AnimatePresence>
          {toasts.map((item, index) => (
            <Toast
              key={item.id}
              toast={item}
              depth={toasts.length - 1 - index}
              onDismiss={() => dismiss(item.id)}
            />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext>
  )
}

/** Calls `onDone` once `ms` of time that was not paused has gone by. */
function useCountdown(ms: number | null, paused: boolean, onDone: () => void) {
  const left = useRef(ms)
  const done = useEffectEvent(onDone)

  useEffect(() => {
    const remaining = left.current
    if (paused || remaining === null) return
    const started = Date.now()
    const timer = setTimeout(done, remaining)
    return () => {
      clearTimeout(timer)
      left.current = remaining - (Date.now() - started)
    }
  }, [paused])
}

function Toast({
  toast,
  depth,
  onDismiss,
}: {
  toast: ToastItem
  /** 0 for the newest toast, 1 for the one behind it, and so on. */
  depth: number
  onDismiss: () => void
}) {
  const leaving = !useIsPresent()
  const inFront = depth === 0 && !leaving
  // Its time stands still while the pointer is on it or the keyboard focus is in it.
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  // -1 or 1 once it has been swiped away to the left or right, so it leaves that way.
  const [swiped, setSwiped] = useState(0)
  useCountdown(lifetime(toast), hovered || focused, onDismiss)
  const { icon: Icon, colour } = tones[toast.tone ?? 'info']
  const { action } = toast

  return (
    <motion.div
      role={toast.tone === 'error' ? 'alert' : 'status'}
      // Only the toast in front can be used; the ones tucked behind it wait their turn.
      inert={!inFront}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      // The front toast gives the stack its size. The others lie behind it, cut to that size.
      className={cx(
        'flex origin-top items-center gap-2 rounded-card border border-on-inverse/15 bg-inverse py-1 pr-1 pl-4 text-on-inverse shadow-raised [--color-focus:var(--color-inverse-primary)]',
        inFront ? 'pointer-events-auto relative' : 'absolute inset-x-0 bottom-0',
        depth > 0 && 'top-0 overflow-hidden',
      )}
      style={{ zIndex: -depth }}
      initial={{ opacity: 0, y: 16 }}
      animate={{
        opacity: depth < VISIBLE ? 1 : 0,
        y: -10 * depth,
        scale: 1 - 0.05 * depth,
        transition: transitions.toastIn,
      }}
      exit={{ opacity: 0, x: swiped * 200, transition: transitions.toastOut }}
      // Swipe sideways to dismiss. A swipe that stops short springs back.
      drag={inFront ? 'x' : false}
      dragSnapToOrigin
      dragTransition={{
        bounceStiffness: springs.pop.stiffness,
        bounceDamping: springs.pop.damping,
      }}
      onDragEnd={(_, { offset, velocity }) => {
        if (Math.abs(offset.x) < 80 && Math.abs(velocity.x) < 500) return
        setSwiped(Math.sign(offset.x))
        onDismiss()
      }}
    >
      <Icon aria-hidden className={cx('size-5 shrink-0', colour)} />
      <p className="min-w-0 flex-1 py-2.5 pl-1 text-sm font-bold">{toast.message}</p>
      {action !== undefined && (
        <button
          type="button"
          onClick={() => {
            action.onAction()
            onDismiss()
          }}
          className="pressable min-h-11 shrink-0 rounded-full px-3 text-sm font-extrabold text-inverse-primary"
        >
          {action.label}
        </button>
      )}
      <Hint text="Close">
        {(hint) => (
          <button
            type="button"
            {...hint}
            aria-label="Close"
            onClick={onDismiss}
            className="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-full"
          >
            <X aria-hidden className="size-5" />
          </button>
        )}
      </Hint>
    </motion.div>
  )
}
