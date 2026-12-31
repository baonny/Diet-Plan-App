import { useEffect, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import type { Id } from '../../core/types'
import { shrinkPhoto } from '../../data/photos'

interface ChosenPhoto {
  /** Shows the picked file straight away. */
  url: string
  /** The smaller copy that gets saved with the recipe. */
  shrunk: Promise<Blob>
}

/** The photo picked in the recipe form: shown at once, made smaller meanwhile, saved on Save. */
export function useChosenPhoto() {
  const store = useStore()
  const [chosen, setChosen] = useState<ChosenPhoto | null>(null)
  const [error, setError] = useState<string>()
  // The file picked last, so an older one that fails late does not undo a newer choice.
  const latest = useRef<Promise<Blob> | null>(null)

  // Gives the preview's address back when the photo is replaced or removed, or the form closes.
  useEffect(() => {
    if (chosen === null) return
    return () => URL.revokeObjectURL(chosen.url)
  }, [chosen])

  function choose(file: File) {
    const shrunk = shrinkPhoto(file)
    latest.current = shrunk
    setChosen({ url: URL.createObjectURL(file), shrunk })
    setError(undefined)
    shrunk.catch(() => {
      if (latest.current !== shrunk) return
      setChosen(null)
      setError("The app can't open this file. Try a JPEG or PNG photo.")
    })
  }

  function remove() {
    latest.current = null
    setChosen(null)
    setError(undefined)
  }

  /**
   * Saves the chosen photo on this device and returns the id it was saved under.
   * Throws when the photo cannot be opened or saved; `error` then says what to do.
   */
  async function save(photo: ChosenPhoto): Promise<Id> {
    const id = crypto.randomUUID()
    const blob = await photo.shrunk
    try {
      await store.savePhoto(id, blob)
    } catch (cause) {
      setError(
        "The photo couldn't be saved on this device. Free up some space or remove the photo, then save again.",
      )
      throw cause
    }
    return id
  }

  return { chosen, error, choose, remove, save }
}
