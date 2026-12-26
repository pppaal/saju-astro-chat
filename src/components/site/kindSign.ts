import type { KindId } from '@/lib/calendar-engine/plain/plainTypes'

/** The pen signs on the pictures of the kinds of days: on our pages and in link previews. */
export const KIND_SIGN = {
  shape: { cross: 'M-30 -30L30 30M30 -30L-30 30', tick: 'M-34 2L-10 26L36 -28' },
  /** Where the sign stands and how big it is, in the measures of the drawing. */
  at: {
    large: { box: '0 0 828 421', at: 'translate(784 376) scale(.86)', paper: 38, ink: 18 },
    small: { box: '0 0 421 421', at: 'translate(344 344) scale(1.5)', paper: 46, ink: 22 },
    // On the edge of the circle, outside the cut: half a cross looks like a tick.
    round: { box: '0 0 421 421', at: 'translate(358 358) scale(1.5)', paper: 46, ink: 22 },
    // The coloured half of a link preview: on the empty ground above the drawing, never on a face.
    preview: { box: '0 0 488 630', at: 'translate(406 78) scale(1.25)', paper: 46, ink: 22 },
  },
} as const

/**
 * A day to take it easy crosses the picture out: that thing is better another day. Rest is what such a day
 * is good for, so it keeps a tick.
 */
export const kindSign = (
  kind: KindId | 'any',
  state: 'best' | 'good' | 'none' | 'easy'
): 'cross' | 'tick' | null =>
  state !== 'easy' || kind === 'any' ? null : kind === 'rest' ? 'tick' : 'cross'
