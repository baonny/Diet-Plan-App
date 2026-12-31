import type { RecipeOrder } from '../../core/dishes'
import { SegmentedControl } from '../../ui/SegmentedControl'
import { RECIPE_ORDERS } from './recipeOrders'

interface RecipeOrderChoiceProps {
  /** Sort a list of recipes in this order with `byRecipeOrder`. */
  value: RecipeOrder
  onChange: (order: RecipeOrder) => void
  className?: string
}

/** Chooses the order recipes are listed in. */
export function RecipeOrderChoice({ value, onChange, className }: RecipeOrderChoiceProps) {
  return (
    <SegmentedControl
      label="Order of the recipes"
      options={RECIPE_ORDERS}
      value={value}
      onChange={onChange}
      className={className}
    />
  )
}
