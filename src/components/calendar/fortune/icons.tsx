/**
 * The calendar's pen marks, drawn once as SVG symbols and used again with <use>. Lines take the
 * colour of the text around them; the fill of a day mark comes from the place that uses it
 * (--mark, see .icGood · .icBest · .icEasy in the CSS and markInk.ts).
 *
 * Three marks only: sun (good) · star (the best day of the month, picked by the engine) · cloud (take
 * it easy). mixed and ordinary days have none (drawnState 'none'). They differ in shape, not just in
 * colour. The same three stand on shared links (components/personal/DayMark), in the home drawing and in
 * the link preview of /calendar; their lines are in src/lib/share/markShapes.ts.
 */
import type { DrawnMark } from '@/lib/calendar-engine/plain/plainWords'
import { DAY_MARK_SHAPES } from '@/lib/share/markShapes'

export type IconId =
  | Exclude<DrawnMark, 'none'>
  | 'left'
  | 'right'
  | 'yes'
  | 'no'
  | 'care'
  | 'cal'
  | 'chat'
  | 'share'
  | 'clock'
  | 'moon'
  | 'night'

export function Icon({ id, className }: { id: IconId; className?: string }) {
  return (
    <svg className={className} aria-hidden="true" focusable="false">
      <use href={`#fc-${id}`} />
    </svg>
  )
}

/** The mark of a day. A day without one draws nothing. */
export function MarkIcon({ mark, className }: { mark: DrawnMark; className?: string }) {
  if (mark === 'none') return null
  return <Icon id={mark} className={className} />
}

const PEN = {
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

/** A mark is small (16px in a cell), so its outline is a little stronger than in the big drawings. */
const MARK = { ...PEN, strokeWidth: 2.4, style: { fill: 'var(--mark, none)' } } as const

/** Everything that is only a line. */
const LINES: Record<Exclude<IconId, 'good' | 'best' | 'easy'>, string> = {
  left: 'M15.1 5.1c-1.9 2.5-4.1 4.8-6.8 7 2.8 2.1 5 4.3 7.1 6.8',
  right: 'M8.9 5.1c1.9 2.5 4.1 4.8 6.8 7-2.8 2.1-5 4.3-7.1 6.8',
  yes: 'M4.6 12.7c2 1.5 3.4 3 4.9 5.2 2.7-4.9 5.6-8.6 10-12',
  no: 'M5.6 5.4c4.5 4 8.7 8.4 12.9 13M18.3 5.2C14 9.5 9.8 13.9 5.7 18.6',
  care: 'M12.2 4.4c.2 3.2.1 6.5-.1 9.7M12 18.9l.1.4',
  cal: 'M4 6.2c5.3-.5 10.7-.2 16.1-.1.2 4.6.2 9.3-.1 14-5.3.4-10.7.3-15.9.1-.3-4.7-.2-9.3-.1-14zM4.1 10.6c5.3-.3 10.6-.2 15.9 0M8.2 3.4l-.1 4.4M16 3.3l.1 4.4',
  chat: 'M4.2 5.3c5.2-.4 10.5-.3 15.7.1.4 3.7.3 7.4-.2 11.1-3.2.3-6.4.3-9.5.2-1.5 1.4-3 2.7-4.7 3.8.2-1.3.2-2.6.1-3.9l-1.5-.3c-.4-3.7-.4-7.3.1-11z',
  share:
    'M12 14.7c.2-3.7.1-7.4-.1-11.1M7.5 8.1c1.6-1.3 3.1-2.7 4.4-4.5 1.3 1.7 2.8 3.2 4.6 4.5M5.8 12c-.4 2.7-.4 5.5-.1 8.3 4.2.3 8.5.3 12.7 0 .2-2.8.2-5.5-.1-8.3',
  clock:
    'M12.2 3.5c5-.1 8.4 3.7 8.3 8.5-.1 4.9-3.7 8.6-8.6 8.5-4.8-.1-8.5-3.7-8.4-8.6.1-4.8 3.8-8.3 8.7-8.4zM12.1 7.4c-.2 1.7-.2 3.2-.1 4.8 1.1.6 2.2 1.3 3.2 2.1',
  moon: 'M12.2 4.3c4.5-.1 7.6 3.3 7.5 7.7-.1 4.4-3.4 7.8-7.8 7.7-4.3-.1-7.7-3.4-7.6-7.8.1-4.3 3.5-7.5 7.9-7.6z',
  night:
    'M10.3 4.3c-1.3 5.9 2.8 10.9 9.2 10.4-1.3 3.5-4.5 5.6-8 5.2-4.3-.5-7.3-3.9-7.2-8 .1-3.7 2.5-6.7 6-7.6z',
}

/** Once per page. `lines`: which marks besides the three for the days. Leave out for all of them. */
export function IconSprite({
  lines = Object.keys(LINES) as (keyof typeof LINES)[],
}: {
  lines?: readonly (keyof typeof LINES)[]
}) {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      {(['good', 'best', 'easy'] as const).map((id) => (
        <symbol key={id} id={`fc-${id}`} viewBox="0 0 32 32">
          <g {...MARK}>
            {DAY_MARK_SHAPES[id].map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
        </symbol>
      ))}
      {lines.map((id) => (
        <symbol key={id} id={`fc-${id}`} viewBox="0 0 24 24">
          <path {...PEN} strokeWidth="2" fill="none" d={LINES[id]} />
        </symbol>
      ))}
    </svg>
  )
}
