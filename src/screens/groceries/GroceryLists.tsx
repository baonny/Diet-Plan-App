import { LayoutGroup, motion } from 'motion/react'
import { useRef, useState, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { useDispatch } from '../../app/store'
import { setGroceryTick, type GroceryLine } from '../../core/grocery'
import type { Id } from '../../core/types'
import { Banner } from '../../ui/Banner'
import { Checkbox } from '../../ui/Checkbox'
import { cx } from '../../ui/cx'
import { transitions } from '../../ui/motion'
import { Section } from '../../ui/Section'
import { lineNote } from './lineNote'

type Toggle = (line: GroceryLine, box: HTMLInputElement) => void

/** Gives the keyboard focus to a line's tick box. */
function focusLine(lists: HTMLElement, line: GroceryLine) {
  lists.querySelector<HTMLElement>(`input[data-line="${CSS.escape(line.key)}"]`)?.focus()
}

interface LineSectionProps {
  title: string
  headingRef: Ref<HTMLHeadingElement>
  lines: GroceryLine[]
  /** The key of the line that moved last. */
  moved: string | undefined
  onToggle: Toggle
}

function LineSection({ title, headingRef, lines, moved, onToggle }: LineSectionProps) {
  return (
    // The whole section slides when the list above it grows or shrinks.
    <motion.div layout="position" transition={transitions.rowMove}>
      <Section title={title} headingRef={headingRef} count={lines.length}>
        {/* The role keeps it a list for VoiceOver, which drops a list without bullets. */}
        <ul role="list">
          {lines.map((line) => (
            <motion.li
              key={line.key}
              // The same id in both lists, so a line that changes list travels there from where it was.
              layoutId={line.key}
              layout="position"
              transition={transitions.rowMove}
              // Every line hides what is behind it, and the one on the move is in front, so it
              // slides over the lines it passes instead of through them.
              className={cx(
                'flex border-b border-line bg-page py-2 last:border-b-0',
                line.key === moved && 'relative z-10',
              )}
            >
              <Checkbox
                strike
                checked={line.ticked}
                onChange={(event) => onToggle(line, event.currentTarget)}
                data-line={line.key}
                className="flex-1"
              >
                <span className="block font-bold wrap-anywhere">{line.name}</span>
                <span className="block text-sm text-ink-muted">{lineNote(line)}</span>
              </Checkbox>
            </motion.li>
          ))}
        </ul>
      </Section>
    </motion.div>
  )
}

interface GroceryListsProps {
  planId: Id
  /** Every line of the plan's grocery list, ticked or not. */
  lines: GroceryLine[]
}

/** The lines still to buy and the lines in the basket. Ticking a line moves it to the other list. */
export function GroceryLists({ planId, lines }: GroceryListsProps) {
  const dispatch = useDispatch()
  const lists = useRef<HTMLDivElement>(null)
  const toBuyHeading = useRef<HTMLHeadingElement>(null)
  const basketHeading = useRef<HTMLHeadingElement>(null)
  const [moved, setMoved] = useState<string>()
  const toBuy = lines.filter((line) => !line.ticked)
  const inBasket = lines.filter((line) => line.ticked)

  const toggle: Toggle = (line, box) => {
    const list = line.ticked ? inBasket : toBuy
    const place = list.indexOf(line)
    const neighbour = list[place + 1] ?? list[place - 1]
    // Only someone on the keyboard is following the focus. After a tap or a click it stays put,
    // so the page never jumps.
    const followsFocus = box.matches(':focus-visible')

    // Drawn at once: the box that had the focus has gone to the other list, so the focus moves
    // on to its neighbour before the next key is pressed.
    flushSync(() => {
      setMoved(line.key)
      dispatch(setGroceryTick(planId, line.key, !line.ticked))
    })
    if (!followsFocus || lists.current === null) return
    if (neighbour !== undefined) focusLine(lists.current, neighbour)
    // The list is empty and gone: the heading of the one that is left takes the focus.
    else (toBuyHeading.current ?? basketHeading.current)?.focus()
  }

  return (
    <div ref={lists}>
      {/* Always there, so the good news is read out when it appears. */}
      <div role="status">
        {toBuy.length === 0 && (
          <Banner tone="success" className="mb-4">
            {"Everything's in the basket."}
          </Banner>
        )}
      </div>
      {/* Each plan's lines travel within its own list: without the plan's id here, a line that
          two plans share would fly across when the address changes from one list to the other. */}
      <LayoutGroup id={planId}>
        <div className="flex flex-col gap-4">
          {toBuy.length > 0 && (
            <LineSection
              title="To buy"
              headingRef={toBuyHeading}
              lines={toBuy}
              moved={moved}
              onToggle={toggle}
            />
          )}
          {inBasket.length > 0 && (
            <LineSection
              title="In the basket"
              headingRef={basketHeading}
              lines={inBasket}
              moved={moved}
              onToggle={toggle}
            />
          )}
        </div>
      </LayoutGroup>
    </div>
  )
}
