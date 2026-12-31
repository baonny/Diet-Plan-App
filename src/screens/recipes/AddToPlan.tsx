import { CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useDispatch, useDoc } from '../../app/store'
import { useToday } from '../../app/today'
import { pickDish } from '../../core/dishes'
import { placesFor, planLabel, plansToAddTo, type PlanPlace } from '../../core/plans'
import { proteinName } from '../../core/proteins'
import type { Recipe } from '../../core/types'
import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'
import { useToast } from '../../ui/useToast'
import { addedWords } from './words'

/**
 * Puts a recipe on the plan in use or the next one, and says where it went. When both could
 * take it, it asks which. When neither has a free day for it, it says so and shows the way on.
 */
export function AddToPlan({ recipe }: { recipe: Recipe }) {
  const doc = useDoc()
  const today = useToday()
  const dispatch = useDispatch()
  const toast = useToast()
  const navigate = useNavigate()
  // The places stay set while the sheet closes, so its buttons do not change under the finger.
  const [offered, setOffered] = useState<PlanPlace[]>([])
  const [asking, setAsking] = useState(false)

  function add(place: PlanPlace) {
    const undo = dispatch(pickDish(place.plan.id, place.group.id, recipe.id))
    toast({
      message: addedWords(doc, place, today),
      tone: 'success',
      action: { label: 'Undo', onAction: undo },
    })
  }

  function sayNoFreeDay() {
    const plans = plansToAddTo(doc, today)
    const [plan] = plans
    if (plan === undefined) {
      toast({
        message: 'You have no plan to add it to.',
        action: { label: 'New plan', onAction: () => void navigate('/plans/new') },
      })
      return
    }
    const protein = proteinName(doc, recipe.mainProteinId)
    toast({
      message: `No free day for ${protein} on your ${plans.length > 1 ? 'plans' : 'plan'}.`,
      action: {
        label: 'Choose your food',
        onAction: () => void navigate(`/plans/${plan.id}/pick`),
      },
    })
  }

  function start() {
    const places = placesFor(doc, recipe, today)
    const [first, second] = places
    if (first === undefined) sayNoFreeDay()
    else if (second === undefined) add(first)
    else {
      setOffered(places)
      setAsking(true)
    }
  }

  function choose(place: PlanPlace) {
    // A second press while the sheet closes must not add again.
    if (!asking) return
    setAsking(false)
    add(place)
  }

  return (
    <>
      <Button variant="secondary" icon={CalendarPlus} onClick={start}>
        Add to plan
      </Button>
      <Sheet open={asking} onClose={() => setAsking(false)} title="Add to which plan?">
        <div className="flex flex-col gap-2">
          {offered.map((place, index) => (
            <Button
              key={place.plan.id}
              variant="secondary"
              className="w-full"
              data-autofocus={index === 0 || undefined}
              onClick={() => choose(place)}
            >
              {place.plan.startDate <= today ? 'This plan' : 'Next plan'}:{' '}
              {planLabel(place.plan, today)}
            </Button>
          ))}
        </div>
      </Sheet>
    </>
  )
}
