import { useState } from 'react'
import { useDoc } from '../../app/store'
import { lastCookedHint } from '../../core/dishes'
import { proteinName } from '../../core/proteins'
import { matchesSearch } from '../../core/recipes'
import type { IsoDate, Recipe } from '../../core/types'
import { RecipePhoto } from '../shared/RecipePhoto'
import { RecipeSearch } from '../shared/RecipeSearch'
import { choiceRow } from './choiceRow'

/** A list this long gets a search box. */
const SEARCH_FROM = 8

interface RecipeChoicesProps {
  /** What the list asks. It takes the focus when the list is shown. */
  question: string
  recipes: Recipe[]
  /** What to say when there is no recipe to offer. */
  none: string
  today: IsoDate
  onChoose: (recipe: Recipe) => void
}

/** Recipes to choose one from with a single tap, each with its protein and when it was last cooked. */
export function RecipeChoices({ question, recipes, none, today, onChoose }: RecipeChoicesProps) {
  const doc = useDoc()
  const [search, setSearch] = useState('')
  const found = recipes.filter((recipe) => matchesSearch(recipe, search))

  return (
    <div className="flex flex-col gap-3">
      <p data-autofocus tabIndex={-1} className="text-ink-muted outline-none">
        {question}
      </p>
      {recipes.length >= SEARCH_FROM && <RecipeSearch value={search} onChange={setSearch} />}
      {found.length === 0 ? (
        <p role="status" className="py-4 text-center font-bold">
          {recipes.length === 0 ? none : 'No recipe matches.'}
        </p>
      ) : (
        <ul role="list" className="flex flex-col gap-1">
          {found.map((recipe) => (
            <li key={recipe.id}>
              <button type="button" onClick={() => onChoose(recipe)} className={choiceRow}>
                <RecipePhoto
                  recipe={recipe}
                  ratio="square"
                  className="w-12 shrink-0 rounded-control"
                />
                <span className="flex min-w-0 flex-col">
                  <span className="font-bold wrap-anywhere">{recipe.name}</span>
                  <span className="text-sm text-ink-muted">
                    {proteinName(doc, recipe.mainProteinId)} ·{' '}
                    {lastCookedHint(doc, recipe.id, today)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
