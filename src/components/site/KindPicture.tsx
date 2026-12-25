import type { KindId } from '@/lib/calendar-engine/plain/plainTypes'
import { DAY_MARK_SHAPES } from '@/lib/share/markShapes'
import { kindArtFile } from './kindArtFiles'
import { KIND_SIGN, kindSign } from './kindSign'
import styles from './KindPicture.module.css'

export interface KindPictureProps {
  /** What the day is about. `any`: a sun day without one kind, drawn as the big mark itself. */
  kind: KindId | 'any'
  /** Under 19: a date is a close friend and work is school. */
  young?: boolean
  /** The mark of the day. It chooses the ground; `none` for a day without a mark or a kind without a day. */
  state: 'best' | 'good' | 'none' | 'easy'
  /** large: the width of its box. small: a square. round: a circle. Both 4.5rem, or `--kind-size`. */
  size: 'large' | 'small' | 'round'
  /** Only where the name of the kind does not stand beside it. */
  alt?: string
  /** For a picture in the first screen. Others load when they come near. */
  first?: boolean
  className?: string
}

/**
 * One of the thirteen kinds of days, the same picture everywhere. The ground tells the mark, and a day to
 * take it easy has a sign on it (kindSign.ts).
 */
export function KindPicture({
  kind,
  young = false,
  state,
  size,
  alt = '',
  first = false,
  className,
}: KindPictureProps) {
  const large = size === 'large'
  const file = (s: 'large' | 'phone' | 'small') => kindArtFile(kind as KindId, s, young)
  const sign = kindSign(kind, state)
  const spot = KIND_SIGN.at[size]
  return (
    <span
      className={[styles.picture, styles[size], className].filter(Boolean).join(' ')}
      data-state={state}
      data-kind={kind}
      data-sign={sign ?? undefined}
    >
      <span className={styles.ground}>
        {kind === 'any' ? (
          <svg
            viewBox={large ? '-32 -5 96 48' : '-4 -4 40 40'}
            className={state === 'best' ? styles.star : styles.sun}
            {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
          >
            {DAY_MARK_SHAPES[state === 'best' ? 'best' : 'good'].map((d) => (
              <path key={d} d={d} />
            ))}
          </svg>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- ready files in two widths
          <img
            // Another day is another picture: the old one must not stay until the new one is here.
            key={file('small')}
            {...(large
              ? {
                  src: file('phone'),
                  srcSet: `${file('phone')} 828w, ${file('large')} 1656w`,
                  // 276px: a phone with three dots to a pixel is sharp enough with the light file.
                  sizes: '(min-width: 600px) 400px, 276px',
                  width: 828,
                  height: 421,
                }
              : { src: file('small'), width: 288, height: 288 })}
            alt={alt}
            loading={first ? 'eager' : 'lazy'}
            decoding="async"
            draggable={false}
          />
        )}
      </span>
      {sign && (
        <svg className={styles.sign} viewBox={spot.box} aria-hidden="true">
          <g transform={spot.at}>
            <path d={KIND_SIGN.shape[sign]} strokeWidth={spot.paper} />
            <path d={KIND_SIGN.shape[sign]} strokeWidth={spot.ink} className={styles[sign]} />
          </g>
        </svg>
      )}
    </span>
  )
}
