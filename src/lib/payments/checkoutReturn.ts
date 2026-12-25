/** After paying, /success brings people back to where they were, with all that stands behind the "?". */
export function rememberCheckoutReturn(): void {
  const { pathname, search } = window.location
  if (pathname === '/pricing' || pathname === '/success') return
  try {
    localStorage.setItem('checkout_return_url', pathname + search)
  } catch {
    // Storage is switched off in this browser: /success then offers its usual next step.
  }
}
