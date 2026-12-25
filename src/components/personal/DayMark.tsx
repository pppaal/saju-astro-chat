import type { DayKind } from '@/lib/calendar-engine/plain/plainTypes'
import { drawnState } from '@/lib/calendar-engine/plain/plainWords'
import styles from './monthSheet.module.css'

type Drawn = 'best' | 'good' | 'easy'

/** The three marks of the calendar as pen drawings, once per page. DayMark points at them. */
export function DayMarkShapes() {
  return (
    <svg className={styles.shapes} aria-hidden="true" focusable="false">
      <symbol id="mark-good" viewBox="0 0 32 32">
        <path d="M16.2 9.9c3.6-.1 6.1 2.6 6.1 6.1 0 3.6-2.8 6.2-6.3 6.1-3.5 0-6.1-2.7-6-6.2 0-3.4 2.7-6 6.2-6z" />
        <path d="M16 3.1l.1 3M16.1 26l-.1 3M3 16.1l3-.1M26 15.9l3 .2M6.8 6.9l2 2M23.3 23.1l2 2.1M6.9 25.1l2.1-2.1M23.1 8.8l2.1-2" />
      </symbol>
      <symbol id="mark-best" viewBox="0 0 32 32">
        <path d="M16.1 2.6l3.9 8.1 8.7 1.1-6.4 6 1.6 8.7-7.8-4.3-7.7 4.4 1.6-8.7-6.5-6 8.8-1.2z" />
      </symbol>
      <symbol id="mark-easy" viewBox="0 0 32 32">
        <path d="M8.4 24.2c5 .3 10-.2 14.9 0 3-.1 5.3-2.4 5.3-5.4 0-3-2-5.1-4.7-5.5-.5-3.7-3.6-6.4-7.5-6.4-3.2 0-5.9 1.9-7 4.9-3.3.2-5.9 2.8-5.9 6.1 0 3.4 2.2 6 4.9 6.3z" />
      </symbol>
    </svg>
  )
}

/** What the calendar draws for a day. Two kinds of day have no mark: they are in between. */
export function markOf(kind: DayKind): Drawn | null {
  const drawn = drawnState(kind)
  return drawn === 'none' ? null : drawn
}

/** One mark. Needs DayMarkShapes on the same page. Give a label where no word stands beside it. */
export function DayMark({
  mark,
  size = 24,
  label,
}: {
  mark: Drawn
  size?: number
  label?: string
}) {
  return (
    <svg
      width={size}
      height={size}
      className={styles[mark]}
      focusable="false"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <use href={`#mark-${mark}`} />
    </svg>
  )
}
