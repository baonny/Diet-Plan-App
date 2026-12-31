import type { ToastOptions } from './useToast'

/**
 * True when `next` is an error that is already showing. An error stays until it is closed,
 * so the same one raised again and again would pile up without end.
 */
export function repeatsError(showing: ToastOptions[], next: ToastOptions): boolean {
  return (
    next.tone === 'error' &&
    showing.some((toast) => toast.tone === 'error' && toast.message === next.message)
  )
}
