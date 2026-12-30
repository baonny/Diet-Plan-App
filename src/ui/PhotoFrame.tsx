import { CookingPot } from 'lucide-react'
import { useState } from 'react'
import { cx } from './cx'

const ratios = {
  photo: 'aspect-4/3',
  square: 'aspect-square',
}

export interface PhotoFrameProps {
  /** The picture's address, or null when there is none. */
  src: string | null
  /** Describes the picture. Leave it empty when the name is written right beside it. */
  alt: string
  ratio?: keyof typeof ratios
  /** Size and corner rounding. */
  className?: string
}

/** A picture in a frame of fixed shape. Without a picture it shows a warm placeholder. */
export function PhotoFrame({ src, alt, ratio = 'photo', className }: PhotoFrameProps) {
  // The address that has finished loading, and the one that could not be loaded.
  const [loaded, setLoaded] = useState<string | null>(null)
  const [broken, setBroken] = useState<string | null>(null)

  return (
    <div
      className={cx(
        'flex items-center justify-center overflow-hidden bg-tint text-edge',
        ratios[ratio],
        className,
      )}
    >
      {src === null || src === broken ? (
        <CookingPot aria-hidden className="h-auto w-[min(3rem,40%)]" />
      ) : (
        <img
          src={src}
          alt={alt}
          onLoad={() => setLoaded(src)}
          onError={() => setBroken(src)}
          className={cx(
            'size-full object-cover transition-opacity duration-150 ease-out',
            loaded !== src && 'opacity-0',
          )}
        />
      )}
    </div>
  )
}
