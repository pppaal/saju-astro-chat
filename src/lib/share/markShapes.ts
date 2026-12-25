import type { DrawnMark } from '@/lib/calendar-engine/plain/plainWords'

/**
 * The three day marks as pen lines on a 32 x 32 field: sun (good), star (best), cloud (take it easy).
 * One copy for the calendar, the shared links and the link previews. Filled and with an ink outline.
 */
export const DAY_MARK_SHAPES: Record<Exclude<DrawnMark, 'none'>, readonly string[]> = {
  good: [
    'M16.2 9.9c3.6-.1 6.1 2.6 6.1 6.1 0 3.6-2.8 6.2-6.3 6.1-3.5 0-6.1-2.7-6-6.2 0-3.4 2.7-6 6.2-6z',
    'M16 3.1l.1 3M16.1 26l-.1 3M3 16.1l3-.1M26 15.9l3 .2M6.8 6.9l2 2M23.3 23.1l2 2.1M6.9 25.1l2.1-2.1M23.1 8.8l2.1-2',
  ],
  best: ['M16.1 2.6l3.9 8.1 8.7 1.1-6.4 6 1.6 8.7-7.8-4.3-7.7 4.4 1.6-8.7-6.5-6 8.8-1.2z'],
  easy: [
    'M8.4 24.2c5 .3 10-.2 14.9 0 3-.1 5.3-2.4 5.3-5.4 0-3-2-5.1-4.7-5.5-.5-3.7-3.6-6.4-7.5-6.4-3.2 0-5.9 1.9-7 4.9-3.3.2-5.9 2.8-5.9 6.1 0 3.4 2.2 6 4.9 6.3z',
  ],
}
