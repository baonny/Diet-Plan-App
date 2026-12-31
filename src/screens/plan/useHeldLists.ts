import { useEffect, useEffectEvent, useState } from 'react'
import { flushSync } from 'react-dom'
import { useDoc, useStore } from '../../app/store'
import type { Dish, Doc, Id } from '../../core/types'
import {
  dishesByPlace,
  focusAfterMove,
  leaving,
  listsAsOf,
  type DishesByPlace,
  type Place,
} from './dishOrder'

/** How long rows wait after the last change before they move, so a tick is seen first. */
const HOLD_MS = 700

interface HeldLists {
  /** The plan's dishes where the data puts them now. */
  sorted: DishesByPlace
  /** The dishes where they are shown: after `hold`, a row waits in its list before it moves. */
  shown: DishesByPlace
  /** The rows that changed list last. */
  arrived: readonly Id[]
  /** Keeps every row where it is for a moment. Call it just before the data changes. */
  hold: () => void
}

/**
 * A plan's "to cook" and "done" lists, with rows that wait a moment before they change list.
 * That way a tick is seen before its row leaves, and nothing moves under a finger. `onMoved`
 * is called once the rows have moved, with where the keyboard focus should go: a row, a list
 * (its heading), or null when the focus can stay where it is.
 */
export function useHeldLists(planId: Id, onMoved: (focus: Dish | Place | null) => void): HeldLists {
  const doc = useDoc()
  const { getDoc } = useStore()
  // The data as it was before the latest changes. While it is kept, every row stays in the
  // list that data puts it in; the row itself already shows the dish as it is now.
  const [before, setBefore] = useState<Doc | null>(null)
  const [arrived, setArrived] = useState<readonly Id[]>([])

  const sorted = dishesByPlace(doc, planId)
  const shown = before === null ? sorted : listsAsOf(before, doc, planId)

  const settle = useEffectEvent(() => {
    const focused = document.activeElement?.closest<HTMLElement>('[data-dish]')?.dataset.dish
    const focus = focused === undefined ? null : focusAfterMove(shown, focused)
    // Done at once, so the rows have moved before the focus does.
    flushSync(() => {
      setBefore(null)
      setArrived(leaving(shown).map((dish) => dish.id))
    })
    onMoved(focus)
  })

  // `doc` is listed so that every change to the data starts the wait again: rows move only
  // once things have been quiet for a moment.
  useEffect(() => {
    if (before === null) return
    const timer = setTimeout(settle, HOLD_MS)
    return () => clearTimeout(timer)
  }, [before, doc])

  function hold() {
    // Read now, not inside the updater: React may run that only after the data has changed.
    const now = getDoc()
    setBefore((held) => held ?? now)
  }

  return { sorted, shown, arrived, hold }
}
