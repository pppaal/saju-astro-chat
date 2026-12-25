import type { DayKind } from '@/lib/calendar-engine/plain/plainTypes'
import { drawnState } from '@/lib/calendar-engine/plain/plainWords'
import { DAY_MARK_SHAPES } from '@/lib/share/markShapes'
import styles from './monthSheet.module.css'

type Drawn = 'best' | 'good' | 'easy'

/** The three marks of the calendar as pen drawings, once per page. DayMark points at them. */
export function DayMarkShapes() {
  return (
    <svg className={styles.shapes} aria-hidden="true" focusable="false">
      {(['good', 'best', 'easy'] as const).map((id) => (
        <symbol key={id} id={`mark-${id}`} viewBox="0 0 32 32">
          {DAY_MARK_SHAPES[id].map((d) => (
            <path key={d} d={d} />
          ))}
        </symbol>
      ))}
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
