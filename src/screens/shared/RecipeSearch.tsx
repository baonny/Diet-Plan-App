import { Search, X } from 'lucide-react'
import { useRef } from 'react'
import { cx } from '../../ui/cx'
import { fieldInput } from '../../ui/Field'
import { IconButton } from '../../ui/IconButton'

interface RecipeSearchProps {
  /** What is typed in the box. Narrow a list of recipes down with `matchesSearch`. */
  value: string
  onChange: (value: string) => void
  className?: string
}

/** The box that searches recipes by name and by ingredient, with a button that empties it. */
export function RecipeSearch({ value, onChange, className }: RecipeSearchProps) {
  const input = useRef<HTMLInputElement>(null)

  function clear() {
    onChange('')
    // The button goes with the text: the focus returns to the box.
    input.current?.focus()
  }

  return (
    <div role="search" className={cx('relative', className)}>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-muted"
      />
      <input
        ref={input}
        type="search"
        aria-label="Search recipes by name or ingredient"
        placeholder="Name or ingredient"
        autoComplete="off"
        enterKeyHint="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        // The browser's own way to empty the box is hidden: the button beside it does that.
        className={cx(fieldInput, 'min-h-12 pr-12 pl-11 [&::-webkit-search-cancel-button]:hidden')}
      />
      {value !== '' && (
        <IconButton
          icon={X}
          aria-label="Clear the search"
          className="absolute top-0.5 right-0.5"
          onClick={clear}
        />
      )}
    </div>
  )
}
