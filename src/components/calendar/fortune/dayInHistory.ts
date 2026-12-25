/**
 * The open day window, kept in the browser's history: the phone's back button closes the window instead of
 * leaving the calendar, and who comes back from another page finds the day open again. The address stays the
 * same, so it is not a new page view (the same way as app/tarot/history/useOpenReading.ts).
 */
export function dayInHistory(): string | null {
  const state = window.history.state as { calendarDay?: unknown } | null
  return typeof state?.calendarDay === 'string' ? state.calendarDay : null
}

/** One entry for the window, whichever days somebody walks through in it. */
export function putDayInHistory(iso: string): void {
  const state = { ...window.history.state, calendarDay: iso }
  if (dayInHistory()) window.history.replaceState(state, '')
  else window.history.pushState(state, '')
}

/** The window was closed by its own button: its entry goes too. */
export function dropDayFromHistory(): void {
  if (dayInHistory()) window.history.back()
}
