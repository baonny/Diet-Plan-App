import { ImagePlus } from 'lucide-react'
import { useRef } from 'react'
import { usePhotoUrl } from '../../app/store'
import type { Id } from '../../core/types'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Field } from '../../ui/Field'
import { PhotoFrame } from '../../ui/PhotoFrame'

interface PhotoFieldProps {
  /** The recipe's saved photo. It shows until another is chosen or it is removed. */
  savedPhotoId: Id | null
  /** The address of a photo chosen in this form, which shows instead. */
  chosenUrl: string | null
  error?: string
  onChoose: (file: File) => void
  onRemove: () => void
}

/** The recipe's photo: a tile to add one, or the photo with ways to replace and remove it. */
export function PhotoField({
  savedPhotoId,
  chosenUrl,
  error,
  onChoose,
  onRemove,
}: PhotoFieldProps) {
  const savedUrl = usePhotoUrl(chosenUrl === null ? savedPhotoId : null)
  const picker = useRef<HTMLInputElement>(null)
  const chooseButton = useRef<HTMLButtonElement>(null)
  const hasPhoto = chosenUrl !== null || savedPhotoId !== null

  return (
    <Field label="Photo (optional)" error={error}>
      {(control) => (
        <Card
          {...control}
          role="group"
          aria-label="Photo"
          className="flex flex-col items-center gap-3"
        >
          {hasPhoto ? (
            <PhotoFrame
              src={chosenUrl ?? savedUrl}
              alt="The photo of this recipe"
              className="w-full max-w-sm rounded-control"
            />
          ) : (
            <ImagePlus aria-hidden className="size-8 text-ink-muted" />
          )}
          <div className="flex flex-wrap justify-center gap-2">
            {/* One button for both, so it keeps the focus when a photo is chosen or removed. */}
            <Button ref={chooseButton} variant="secondary" onClick={() => picker.current?.click()}>
              {hasPhoto ? 'Replace' : 'Add a photo'}
            </Button>
            {hasPhoto && (
              <Button
                variant="ghost"
                onClick={() => {
                  onRemove()
                  chooseButton.current?.focus()
                }}
              >
                Remove
              </Button>
            )}
          </div>
          {/* No `capture`, so phones offer both the camera and the photo library. */}
          <input
            ref={picker}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              // Emptied so that picking the same file again still counts as a change.
              event.target.value = ''
              if (file !== undefined) onChoose(file)
            }}
          />
        </Card>
      )}
    </Field>
  )
}
