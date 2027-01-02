import { createHashRouter } from 'react-router'
import { DiaryScreen } from '../screens/DiaryScreen'
import { GroceriesScreen } from '../screens/GroceriesScreen'
import { HomeScreen } from '../screens/HomeScreen'
import { NewPlanScreen } from '../screens/NewPlanScreen'
import { NotFoundScreen } from '../screens/NotFoundScreen'
import { PickScreen } from '../screens/PickScreen'
import { PlanScreen } from '../screens/PlanScreen'
import { PlansScreen } from '../screens/PlansScreen'
import { ProteinsScreen } from '../screens/ProteinsScreen'
import { RecipeFormScreen } from '../screens/RecipeFormScreen'
import { RecipeScreen } from '../screens/RecipeScreen'
import { RecipesScreen } from '../screens/RecipesScreen'
import { SettingsScreen } from '../screens/SettingsScreen'
import { ShoppingScreen } from '../screens/ShoppingScreen'
import { SyncScreen } from '../screens/SyncScreen'
import { AppShell } from './AppShell'

/**
 * Every address in the app. Addresses live after the "#" (a hash router), because the app is
 * served as plain files from GitHub Pages, which knows nothing about these paths.
 */
export const router = createHashRouter([
  {
    Component: AppShell,
    children: [
      { path: '/', Component: HomeScreen },
      { path: '/plans', Component: PlansScreen },
      { path: '/plans/new', Component: NewPlanScreen },
      { path: '/plans/:planId', Component: PlanScreen },
      { path: '/plans/:planId/pick', Component: PickScreen },
      { path: '/plans/:planId/groceries', Component: GroceriesScreen },
      // The grocery list of the current plan.
      { path: '/groceries', Component: GroceriesScreen },
      { path: '/groceries/usual', Component: ShoppingScreen },
      { path: '/recipes', Component: RecipesScreen },
      { path: '/recipes/new', Component: RecipeFormScreen },
      { path: '/recipes/:recipeId', Component: RecipeScreen },
      { path: '/recipes/:recipeId/edit', Component: RecipeFormScreen },
      // With a day (2027-01-04), the diary shows that day open.
      { path: '/diary/:date?', Component: DiaryScreen },
      { path: '/settings', Component: SettingsScreen },
      { path: '/settings/proteins', Component: ProteinsScreen },
      { path: '/settings/sync', Component: SyncScreen },
      { path: '*', Component: NotFoundScreen },
    ],
  },
])
