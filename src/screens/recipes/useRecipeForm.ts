import { useEffect, useRef, useState } from 'react'
import { useBlocker, useNavigate, useSearchParams } from 'react-router'
import { useDispatch, useDoc } from '../../app/store'
import {
  copyDraft,
  draftOf,
  saveRecipe,
  validateRecipe,
  type RecipeErrors,
} from '../../core/recipes'
import type { Recipe } from '../../core/types'
import { useToast } from '../../ui/useToast'
import { recipePath } from '../shared/cameFrom'
import {
  isChanged,
  startDraft,
  withoutStepNumbers,
  type FormDraft,
  type IngredientRow,
} from './formDraft'
import { useChosenPhoto } from './useChosenPhoto'

/** The fields that can have an error, in the order they come on screen. */
const checkedFields = ['name', 'mainProteinId', 'link'] as const

/** Puts the cursor in a field and brings it to the middle of the screen, clear of the bars. */
function showField(field: HTMLElement | null) {
  const control = field?.querySelector<HTMLElement>('input') ?? field
  control?.focus({ preventScroll: true })
  control?.scrollIntoView({ block: 'center' })
}

/**
 * What the recipe form holds and does: what was typed, what is wrong with it, and saving it.
 * `recipe` is the one being changed. Without it the form makes a new recipe, which starts as
 * a copy of `copyOf` when that is given.
 */
export function useRecipeForm(recipe: Recipe | undefined, copyOf?: Recipe) {
  const doc = useDoc()
  const dispatch = useDispatch()
  const toast = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  // Both stay as they are while the form is open, whatever a sync does to the recipe meanwhile.
  const [id] = useState(() => recipe?.id ?? crypto.randomUUID())
  const [start] = useState(() => {
    const wanted = searchParams.get('protein') ?? ''
    const draft = recipe === undefined && copyOf !== undefined ? copyDraft(copyOf) : draftOf(recipe)
    return startDraft(draft, doc.proteins[wanted]?.deleted === false ? wanted : '')
  })
  const [draft, setDraft] = useState(start)
  const photo = useChosenPhoto()
  const [saving, setSaving] = useState(false)

  // Errors show from the first press of Save, and each one goes as soon as it is fixed.
  const [saveTried, setSaveTried] = useState(false)
  const check = validateRecipe(doc, withoutStepNumbers(draft))
  const errors: RecipeErrors = saveTried && !check.ok ? check.errors : {}
  const fields = {
    name: useRef<HTMLInputElement>(null),
    mainProteinId: useRef<HTMLDivElement>(null),
    link: useRef<HTMLInputElement>(null),
  }

  // Leaving asks first while something would be lost. It stops asking the moment the recipe is
  // saved or the changes are given up: the router still knows this form for an instant after it.
  const mayLeave = useRef(false)
  const changed = photo.chosen !== null || isChanged(start, draft)
  const blocker = useBlocker(() => changed && !mayLeave.current)

  // Reloading or closing the page is not the router's to stop: there the browser asks.
  useEffect(() => {
    if (!changed) return
    const ask = (event: BeforeUnloadEvent) => {
      if (!mayLeave.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [changed])

  function set(change: Partial<FormDraft>) {
    setDraft((current) => ({ ...current, ...change }))
  }

  function changeIngredients(change: (rows: IngredientRow[]) => IngredientRow[]) {
    setDraft((current) => ({ ...current, ingredients: change(current.ingredients) }))
  }

  function removePhoto() {
    photo.remove()
    set({ photoId: null })
  }

  function discardChanges() {
    if (blocker.state !== 'blocked') return
    mayLeave.current = true
    blocker.proceed()
  }

  async function save() {
    // Saved or given up already: a second press has nothing left to do.
    if (mayLeave.current) return
    if (!check.ok) {
      setSaveTried(true)
      const first = checkedFields.find((field) => check.errors[field] !== undefined)
      if (first !== undefined) showField(fields[first].current)
      return
    }

    let photoId = draft.photoId
    if (photo.chosen !== null) {
      setSaving(true)
      try {
        photoId = await photo.save(photo.chosen)
      } catch {
        // The photo field says what went wrong and what to do.
        setSaving(false)
        return
      }
      // Saving the photo took a moment, in which the form may have been saved or given up.
      if (mayLeave.current) return
    }

    const undo = dispatch(saveRecipe(id, { ...check.input, photoId }))
    toast({ message: 'Recipe saved', tone: 'success', action: { label: 'Undo', onAction: undo } })
    mayLeave.current = true
    // Back on the recipe's page still leads to the screen it was opened from.
    void navigate(recipePath(id, searchParams.get('from')), { replace: true })
  }

  return {
    draft,
    set,
    changeIngredients,
    errors,
    fields,
    photo,
    removePhoto,
    saving,
    save,
    askingToLeave: blocker.state === 'blocked',
    keepEditing: () => blocker.reset?.(),
    discardChanges,
  }
}
