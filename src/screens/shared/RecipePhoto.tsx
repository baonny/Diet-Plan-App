import { usePhotoUrl } from '../../app/store'
import type { Recipe } from '../../core/types'
import { PhotoFrame } from '../../ui/PhotoFrame'

interface RecipePhotoProps {
  recipe: Recipe
  /** Leave out where the recipe's name is shown right beside the photo. */
  alt?: string
  ratio?: 'photo' | 'square'
  className?: string
}

/** A recipe's photo, or the warm placeholder while it has none or it has not arrived yet. */
export function RecipePhoto({ recipe, alt = '', ratio, className }: RecipePhotoProps) {
  return (
    <PhotoFrame src={usePhotoUrl(recipe.photoId)} alt={alt} ratio={ratio} className={className} />
  )
}
