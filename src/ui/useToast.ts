import { createContext, use } from 'react'

export interface ToastOptions {
  message: string
  tone?: 'info' | 'success' | 'error'
  /** One button on the toast, such as Undo. Pressing it also closes the toast. */
  action?: { label: string; onAction: () => void }
}

export type ShowToast = (options: ToastOptions) => void

/** Filled in by ToastProvider. */
export const ToastContext = createContext<ShowToast | null>(null)

/**
 * Returns `toast(options)`, which shows a short message at the bottom of the screen.
 * It stays 5 seconds, 8 with an action, and an error stays until it is closed.
 */
export function useToast(): ShowToast {
  const toast = use(ToastContext)
  if (toast === null) throw new Error('useToast needs a ToastProvider above it')
  return toast
}
