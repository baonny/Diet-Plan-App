import { BookOpen, CalendarDays, NotebookPen, Settings, ShoppingBasket } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { SyncStatusIcon } from '../screens/settings/SyncStatusIcon'
import { isPaused, statusLook } from '../screens/settings/syncStatus'
import { useSyncStatus } from './sync'

const tabs = [
  { to: '/', label: 'Plan', icon: CalendarDays },
  { to: '/recipes', label: 'Recipes', icon: BookOpen },
  { to: '/groceries', label: 'Groceries', icon: ShoppingBasket },
  { to: '/diary', label: 'Diary', icon: NotebookPen },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function isUnder(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`)
}

/** The tab a screen belongs to. Plans belong to Plan, except a plan's grocery list. */
function tabOf(path: string): string | undefined {
  if (isUnder(path, '/plans')) return path.endsWith('/groceries') ? '/groceries' : '/'
  return tabs.find((tab) => (tab.to === '/' ? path === '/' : isUnder(path, tab.to)))?.to
}

/**
 * What counts as one screen. A day of the diary opens over the diary, so the two are the same
 * screen: the diary stays as it is, unfolded months and all, while the day opens and closes.
 */
function screenOf(path: string): string {
  return isUnder(path, '/diary') ? '/diary' : path
}

/**
 * iPhones sometimes keep measuring the screen as it was with the keyboard open, which leaves the
 * tab bar in the middle of it. Setting the scroll position again, to where it is, makes the
 * page measure itself afresh: when the keyboard has closed and when the app comes back.
 */
function useFreshLayout() {
  useEffect(() => {
    const settle = () =>
      requestAnimationFrame(() => window.scrollTo(window.scrollX, window.scrollY))
    // Only a box that was typed in brings the keyboard, so only leaving one counts.
    const onFocusOut = (event: FocusEvent) =>
      event.target instanceof Element && event.target.matches('input, textarea') && settle()
    const onVisible = () => document.visibilityState === 'visible' && settle()
    document.addEventListener('focusout', onFocusOut)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('focusout', onFocusOut)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
}

/**
 * The frame around every screen: the tabs (a bar along the bottom on phones, a rail down the
 * left side from 1024px) and the column the screen itself is shown in.
 */
export function AppShell() {
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  useFreshLayout()
  const currentTab = tabOf(pathname)
  const syncStatus = useSyncStatus()
  // While sync is paused, the tab that leads to its fix carries a dot.
  const dottedTab = isPaused(syncStatus) ? '/settings' : undefined

  return (
    <>
      {/* Out of sight above the screen until the keyboard reaches it. */}
      <button
        type="button"
        onClick={() => main.current?.focus()}
        className="fixed top-3 left-3 z-30 -translate-y-20 rounded-full bg-surface px-5 py-3 font-bold text-primary focus-visible:translate-y-0 focus-visible:shadow-raised"
      >
        Skip to content
      </button>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:inset-y-0 lg:right-auto lg:flex lg:w-rail lg:flex-col lg:border-t-0 lg:border-r lg:p-4"
      >
        <p className="mb-6 hidden items-center gap-3 px-2 text-xl font-extrabold lg:flex">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-10" />
          Dinner Plan
        </p>
        <ul className="flex h-tab-bar lg:h-auto lg:flex-col lg:gap-1">
          {tabs.map(({ to, label, icon: Icon }) => (
            <li key={to} className="flex-1">
              {/* The current tab is marked by a filled pill and heavier text, not by colour alone. */}
              <Link
                to={to}
                aria-current={to === currentTab ? 'page' : undefined}
                aria-label={to === dottedTab ? `${label}, sync needs attention` : undefined}
                className="group/tab pressable flex h-full flex-col items-center justify-center gap-0.5 text-xs font-bold text-ink-muted -outline-offset-2 aria-[current=page]:font-extrabold aria-[current=page]:text-ink lg:h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-full lg:px-2 lg:text-base lg:outline-offset-2 lg:aria-[current=page]:bg-primary-soft"
              >
                <span className="relative flex h-8 w-16 items-center justify-center rounded-full group-aria-[current=page]/tab:bg-primary group-aria-[current=page]/tab:text-on-primary lg:w-12">
                  <Icon aria-hidden className="size-6" />
                  {to === dottedTab && (
                    // On the icon's top right corner, ringed so it also shows on the filled pill.
                    <span
                      aria-hidden
                      className="absolute top-0 left-1/2 ml-1.5 size-2.5 rounded-full bg-danger ring-2 ring-surface"
                    />
                  )}
                </span>
                {label}
              </Link>
            </li>
          ))}
        </ul>
        {/* How sync is doing, at the foot of the rail. Phones have no room for it in the bar. */}
        <Link
          to="/settings/sync"
          className="pressable mt-auto hidden h-12 items-center gap-3 rounded-full px-2 text-xs font-bold text-ink-muted lg:flex"
        >
          <span className="flex w-12 shrink-0 justify-center">
            <SyncStatusIcon status={syncStatus} className="size-5" />
          </span>
          <span className="sr-only">Sync: </span>
          {statusLook(syncStatus).words}
        </Link>
      </nav>

      <div className="pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[calc(var(--spacing-tab-bar)+env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] lg:pb-0 lg:pl-rail">
        <main
          ref={main}
          tabIndex={-1}
          className="mx-auto max-w-content px-4 pt-4 pb-8 outline-none lg:pt-8 lg:pb-12"
        >
          {/* A new key for each screen, so every new screen fades in. */}
          <div key={screenOf(pathname)} className="animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>

      <ScrollRestoration />
    </>
  )
}
