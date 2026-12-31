import { NotebookPen } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useDispatch, useDoc } from '../../app/store'
import { diary, updateDay } from '../../core/diary'
import type { IsoDate } from '../../core/types'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { ChoiceChip } from '../../ui/ChoiceChip'
import { transitions } from '../../ui/motion'
import { DayNoteSheet } from '../diary/DayNoteSheet'
import { FEELINGS } from '../diary/words'

/**
 * "How did you feel today?", answered with one tap. It only asks once today's dinner is ticked
 * off, and once answered it shows the answer instead of asking again.
 */
export function TodayFeeling({ today }: { today: IsoDate }) {
  const doc = useDoc()
  const dispatch = useDispatch()
  // The day the note sheet is about. Kept while the sheet closes, also past midnight.
  const [noteDay, setNoteDay] = useState(today)
  const [noteOpen, setNoteOpen] = useState(false)
  const [day] = diary(doc, today, today)
  if (day === undefined) return null
  const { feeling, stomachAche, bloating, note } = day.notes
  // The card stays while its sheet is open, whatever is cleared there.
  if (day.meals.length === 0 && feeling === null && !noteOpen) return null
  const hasMore = stomachAche || bloating || note !== null

  return (
    <motion.div layout="position" transition={transitions.rowMove}>
      <Card className="flex flex-col gap-2">
        <fieldset>
          <legend className="font-bold">
            {feeling === null ? 'How did you feel today?' : 'How you felt today'}
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {FEELINGS.map(({ value, label }) => (
              // A tick box, not a radio button: tapping the chosen feeling takes it away again.
              <ChoiceChip
                key={value}
                type="checkbox"
                checked={feeling === value}
                onChange={(checked) =>
                  dispatch(updateDay(today, { feeling: checked ? value : null }))
                }
              >
                {label}
              </ChoiceChip>
            ))}
          </div>
        </fieldset>
        <Button
          variant="ghost"
          icon={NotebookPen}
          className="-ml-3 self-start"
          onClick={() => {
            setNoteDay(today)
            setNoteOpen(true)
          }}
        >
          {hasMore ? "See today's notes" : 'Add more about today'}
        </Button>
      </Card>
      <DayNoteSheet date={noteDay} open={noteOpen} onClose={() => setNoteOpen(false)} />
    </motion.div>
  )
}
