import { Ellipsis, House, Trash2 } from 'lucide-react'
import { LayoutGroup, motion } from 'motion/react'
import { useRef, useState, type Ref, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { useDispatch, useDoc } from '../../app/store'
import {
  removeGroceryItem,
  setGroceryAtHome,
  setGroceryItemTick,
  setGroceryTick,
} from '../../core/grocery'
import { groceryHabit, shops } from '../../core/groceryHabits'
import type { Command, Id } from '../../core/types'
import { Banner } from '../../ui/Banner'
import { Checkbox } from '../../ui/Checkbox'
import { cx } from '../../ui/cx'
import { IconButton } from '../../ui/IconButton'
import { transitions } from '../../ui/motion'
import { Section } from '../../ui/Section'
import { useToast } from '../../ui/useToast'
import { HabitSheet } from './HabitSheet'
import { lineNote, moreNeededNote } from './lineNote'
import { UsualItemsTip, useTipHidden } from './UsualItemsTip'
import { byShop, sectionOf, type GroceryRow, type SectionName, type ShopGroup } from './rows'

/** The things a row can be asked to do. `control` is the box or button that was used. */
interface RowActions {
  onTick: (row: GroceryRow, control: HTMLElement) => void
  onAtHome: (row: GroceryRow, control: HTMLElement) => void
  onRemove: (row: GroceryRow, control: HTMLElement) => void
  /** Opens what is set for the row's ingredient: its shop, and whether it is usually at home. */
  onMore: (row: GroceryRow) => void
}

/** The quieter words under a row's name. */
function RowNotes({ row, usual }: { row: GroceryRow; usual: boolean }) {
  if (row.kind === 'item') return <span className="block text-sm text-ink-muted">Added by you</span>

  const moreNeeded = moreNeededNote(row.line)
  return (
    <>
      <span className="block text-sm text-ink-muted">{lineNote(row.line)}</span>
      {/* Why a row nobody touched is here already. */}
      {usual && <span className="block text-sm text-ink-muted">Usually at home</span>}
      {moreNeeded !== undefined && <span className="block text-sm font-bold">{moreNeeded}</span>}
    </>
  )
}

interface RowSectionProps extends RowActions {
  title: string
  headingRef: Ref<HTMLHeadingElement>
  /** The rows, in the parts they are shown in. Only a list split by shop names its parts. */
  groups: ShopGroup[]
  /** The id of the row that moved last. */
  moved: string | undefined
  /** Quiet lines of help above the rows. */
  hints?: (string | undefined)[]
}

function RowSection({
  title,
  headingRef,
  groups,
  moved,
  hints = [],
  onTick,
  onAtHome,
  onRemove,
  onMore,
}: RowSectionProps) {
  const count = groups.reduce((sum, group) => sum + group.rows.length, 0)
  const named = groups.some((group) => group.shop !== null)
  const doc = useDoc()

  return (
    // The whole section slides when the list above it grows or shrinks.
    <motion.div layout="position" transition={transitions.rowMove}>
      <Section title={title} headingRef={headingRef} count={count}>
        {hints.map(
          (hint) =>
            hint !== undefined && (
              <p key={hint} className="text-sm text-ink-muted">
                {hint}
              </p>
            ),
        )}
        {groups.map(({ shop, rows }) => (
          <div key={shop ?? ''}>
            {named && (
              <motion.h3
                layout="position"
                transition={transitions.rowMove}
                className="mt-2 flex items-baseline gap-2 text-sm font-extrabold text-primary"
              >
                {shop ?? 'Anywhere'}
                <span className="font-bold text-ink-muted tabular-nums">{rows.length}</span>
              </motion.h3>
            )}
            {/* The role keeps it a list for VoiceOver, which drops a list without bullets. */}
            <ul role="list">
              {rows.map((row) => (
                <motion.li
                  key={row.id}
                  // The same id in every list, so a row that changes list travels there from where it was.
                  layoutId={row.id}
                  layout="position"
                  transition={transitions.rowMove}
                  // Every row hides what is behind it, and the one on the move is in front, so it
                  // slides over the rows it passes instead of through them.
                  className={cx(
                    'flex items-center gap-1 border-b border-line bg-page py-2 last:border-b-0',
                    row.id === moved && 'relative z-10',
                  )}
                >
                  <Checkbox
                    strike
                    checked={sectionOf(row) !== 'toBuy'}
                    onChange={(event) => onTick(row, event.currentTarget)}
                    data-row={row.id}
                    className="min-w-0 flex-1"
                  >
                    <span className="block font-bold wrap-anywhere">{row.name}</span>
                    <RowNotes
                      row={row}
                      usual={
                        sectionOf(row) === 'atHome' && groceryHabit(doc, row.name).usuallyAtHome
                      }
                    />
                  </Checkbox>
                  {row.kind === 'item' && (
                    <IconButton
                      icon={Trash2}
                      aria-label={`Remove ${row.name}`}
                      onClick={(event) => onRemove(row, event.currentTarget)}
                    />
                  )}
                  {row.kind === 'line' && sectionOf(row) === 'toBuy' && (
                    <IconButton
                      icon={House}
                      label="At home"
                      aria-label={`Have ${row.name} at home`}
                      onClick={(event) => onAtHome(row, event.currentTarget)}
                    />
                  )}
                  <IconButton
                    icon={Ellipsis}
                    aria-label={`More for ${row.name}`}
                    onClick={() => onMore(row)}
                  />
                </motion.li>
              ))}
            </ul>
          </div>
        ))}
      </Section>
    </motion.div>
  )
}

interface GroceryListsProps {
  planId: Id
  /** Every row of the plan's grocery list, A to Z. */
  rows: GroceryRow[]
  /** Takes the keyboard focus when the last row has gone. */
  addInput: RefObject<HTMLInputElement | null>
}

/**
 * What is still to buy, what is at home and what is in the basket. Ticking a row, or saying
 * it is at home, moves it to another list.
 */
export function GroceryLists({ planId, rows, addInput }: GroceryListsProps) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  const lists = useRef<HTMLDivElement>(null)
  const toBuyHeading = useRef<HTMLHeadingElement>(null)
  const atHomeHeading = useRef<HTMLHeadingElement>(null)
  const basketHeading = useRef<HTMLHeadingElement>(null)
  const [moved, setMoved] = useState<string>()
  const [editing, setEditing] = useState<GroceryRow | null>(null)
  const inSection = (name: SectionName) => rows.filter((row) => sectionOf(row) === name)
  // To buy is shown shop by shop, so its rows are kept in that order.
  const toBuyGroups = byShop(inSection('toBuy'), (name) => groceryHabit(doc, name).shop)
  const toBuy = toBuyGroups.flatMap((group) => group.rows)
  const atHome = inSection('atHome')
  const inBasket = inSection('inBasket')

  /** Makes a change that takes a row out of its list. Returns what takes the change back. */
  function move(row: GroceryRow, control: HTMLElement, command: Command) {
    const list = sectionOf(row) === 'toBuy' ? toBuy : inSection(sectionOf(row))
    const place = list.indexOf(row)
    const neighbour = list[place + 1] ?? list[place - 1]
    // Only someone on the keyboard is following the focus. After a tap or a click it stays put,
    // so the page never jumps.
    const followsFocus = control.matches(':focus-visible')

    // Drawn at once: the control that had the focus has gone, so the focus moves on to the
    // row's neighbour before the next key is pressed.
    const undo = flushSync(() => {
      setMoved(row.id)
      return dispatch(command)
    })
    if (!followsFocus) return undo
    if (neighbour !== undefined) {
      lists.current
        ?.querySelector<HTMLElement>(`input[data-row="${CSS.escape(neighbour.id)}"]`)
        ?.focus()
    } else {
      // The list is empty and gone: the heading of the first one that is left takes the focus.
      const left =
        toBuyHeading.current ?? atHomeHeading.current ?? basketHeading.current ?? addInput.current
      left?.focus()
    }
    return undo
  }

  const actions: RowActions = {
    onTick: (row, control) => {
      const ticked = sectionOf(row) === 'toBuy'
      const command =
        row.kind === 'item'
          ? setGroceryItemTick(row.item.id, ticked)
          : setGroceryTick(planId, row.line.key, ticked)
      move(row, control, command)
    },
    onAtHome: (row, control) => {
      if (row.kind !== 'line') return
      const undo = move(row, control, setGroceryAtHome(planId, row.line.key, true))
      // The row goes to a list that may be off the screen, so the toast says where it went.
      toast({ message: `${row.name} is at home`, action: { label: 'Undo', onAction: undo } })
    },
    onRemove: (row, control) => {
      if (row.kind !== 'item') return
      const undo = move(row, control, removeGroceryItem(row.item.id))
      toast({ message: `${row.name} removed`, action: { label: 'Undo', onAction: undo } })
    },
    onMore: setEditing,
  }
  const canBeAtHome = toBuy.some((row) => row.kind === 'line')
  // Each help line goes for good once the person has done what it explains.
  const ticks = Object.values(doc.groceryTicks)
  const howToTick =
    ticks.length > 0
      ? undefined
      : canBeAtHome
        ? "Tick what you've bought. Tap At home for what you already have."
        : "Tick what you've bought."
  const putBack = ticks.some((tick) => tick.deleted)
    ? undefined
    : 'Untick to put it back on To buy.'
  // The tip is for someone who has never set a usual item or a shop. It says what the help
  // line about shops says, so only one of the two shows.
  const [tipHidden, hideTip] = useTipHidden()
  const showTip = !tipHidden && Object.keys(doc.groceryHabits).length === 0
  const howToSetShop =
    showTip || shops(doc).length > 0
      ? undefined
      : 'Tap the three dots to say where you usually buy something.'

  return (
    <div ref={lists}>
      {showTip && <UsualItemsTip onHide={hideTip} />}
      {/* Always there, so the good news is read out when it appears. */}
      <div role="status">
        {toBuy.length === 0 && (
          <Banner tone="success" className="mb-4">
            {atHome.length === 0 ? "Everything's in the basket." : 'Nothing left to buy.'}
          </Banner>
        )}
      </div>
      {/* Each plan's rows travel within its own list: without the plan's id here, a row that
          two plans share would fly across when the list changes from one plan to the other. */}
      <LayoutGroup id={planId}>
        <div className="flex flex-col gap-4">
          {toBuy.length > 0 && (
            <RowSection
              title="To buy"
              headingRef={toBuyHeading}
              groups={toBuyGroups}
              moved={moved}
              hints={[howToTick, howToSetShop]}
              {...actions}
            />
          )}
          {atHome.length > 0 && (
            <RowSection
              title="Have at home"
              headingRef={atHomeHeading}
              groups={[{ shop: null, rows: atHome }]}
              moved={moved}
              hints={[putBack]}
              {...actions}
            />
          )}
          {inBasket.length > 0 && (
            <RowSection
              title="In the basket"
              headingRef={basketHeading}
              groups={[{ shop: null, rows: inBasket }]}
              moved={moved}
              hints={[putBack]}
              {...actions}
            />
          )}
        </div>
      </LayoutGroup>
      <HabitSheet
        name={editing?.name ?? null}
        canBeAtHome={editing?.kind === 'line'}
        onClose={() => setEditing(null)}
      />
    </div>
  )
}
