/**
 * Runs `job` once the dialog that is open now has closed. For moving the focus when the button
 * that opened the dialog is gone by then: while a dialog is open, nothing outside it can take
 * the focus, and when it closes the focus has nowhere to return to.
 */
export function afterDialogCloses(job: () => void): void {
  // "close" does not travel up from the dialog, so it is caught on its way down to it.
  document.addEventListener('close', job, { capture: true, once: true })
}
