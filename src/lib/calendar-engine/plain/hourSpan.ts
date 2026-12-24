/**
 * The smoother hours of a day as minutes. They reach the page as text ('3:00 pm – 11:00 pm and …'), and two
 * places need the longest stretch of them: the grey line of a day (calendarView.shortHours) and the picker
 * of the lines (dayActs), so that "before lunch" never stands next to "best 7–11 pm".
 *
 * Pure.
 */
export interface ClockSpan {
  /** Minutes of the day. `to` is smaller than `from` when the stretch ends after midnight. */
  from: number
  to: number
}

/** 'h:mm am' · '오전 h:mm' → minutes of the day. */
function minutesOf(s: string): number | null {
  const en = /^(\d{1,2}):(\d{2}) (am|pm)$/.exec(s)
  const ko = en ? null : /^(오전|오후) (\d{1,2}):(\d{2})$/.exec(s)
  if (!en && !ko) return null
  const h = Number(en ? en[1] : ko?.[2]) % 12
  const m = Number(en ? en[2] : ko?.[3])
  return (en ? en[3] === 'pm' : ko?.[1] === '오후') ? (h + 12) * 60 + m : h * 60 + m
}

function spansOf(hours: string | null): ClockSpan[] {
  const spans: ClockSpan[] = []
  for (const part of hours?.split(/ and |, /) ?? []) {
    const [a, b] = part.split(' – ').map(minutesOf)
    if (a == null || b == null) return []
    spans.push({ from: a, to: b })
  }
  return spans
}

/** Which of the stretches is the longest: the first one when two are equal, -1 when there is none. */
export function longestSpanAt(hours: string | null): number {
  const long = (s: ClockSpan) => (s.to > s.from ? s.to : s.to + 1440) - s.from
  const all = spansOf(hours).map(long)
  return all.indexOf(Math.max(...all))
}

/** The longest stretch. null: nothing to show, or a form we don't know. */
export const longestSpan = (hours: string | null): ClockSpan | null =>
  spansOf(hours)[longestSpanAt(hours)] ?? null
