'use client'

import { Fragment } from 'react'
import { KindPicture } from '@/components/site/KindPicture'
import { Drawing } from './Drawing'
import { Go } from './Go'
import { useHome } from './HomeFace'
import styles from './home.module.css'
import { useToday } from './useToday'
import { HOME_WORDS, homeDate } from './words'

/** From this many letters on, a line is set a step smaller, so that three rows are always enough. */
const LONG_LINE = 34

/**
 * The blue band for somebody we know: the name, the things and the picture of today, word for word the
 * calendar's. The answer comes a moment later, a screen reader says it when it is there. An empty circle waits
 * in the place of the picture; the drawing of the calendar stands there when no picture comes.
 */
export function TodayFace() {
  const { day, locale } = useHome()
  const today = useToday()
  const w = HOME_WORDS[locale].calendar
  const known = today && today !== 'none' ? today : null
  const line = !known
    ? styles.line
    : known.about
      ? `${styles.line} ${styles.things}`
      : known.line.length > LONG_LINE
        ? `${styles.line} ${styles.lineLong}`
        : styles.line
  return (
    <>
      <div className={styles.words} data-f="back" aria-live="polite">
        {/* The date comes with the answer, so it can never belong to another day than the title. */}
        <p className={styles.day}>{homeDate(known?.date ?? day, locale)}</p>
        <div className={styles.answer}>
          <h2>{known?.title ?? w.waiting}</h2>
          <p className={line} data-waiting={today ? undefined : ''}>
            {/* Without an answer the plain question takes the place of the sentence, and nothing moves. */}
            {known
              ? known.about
                ? wholeThings(known.line)
                : wholeDate(known.line)
              : today && w.line}
          </p>
        </div>
        <p className={styles.go}>
          <Go>{w.see}</Go>
        </p>
      </div>
      {today && !known?.about ? (
        <Drawing of="calendar" face="back" />
      ) : (
        <span className={styles.art} data-art="today" data-f="back">
          {known?.about && (
            <KindPicture
              kind={known.about}
              young={known.young}
              state={known.kind === 'plain' ? 'none' : known.kind}
              size="round"
              first
            />
          )}
        </span>
      )}
    </>
  )
}

/** "Thu, Jan 7." stays together. */
function wholeDate(line: string): string {
  return line.replace(/\w{3}, \w{3} \d+\.$/, (date) => date.replaceAll(' ', '\u00a0'))
}

/** "golf · the gym · a hike": a row ends between two things, never inside one. */
function wholeThings(line: string) {
  const things = line.split(' · ')
  return things.map((thing, i) => (
    <Fragment key={thing}>
      {i > 0 && ' '}
      <span>{i < things.length - 1 ? `${thing} ·` : thing}</span>
    </Fragment>
  ))
}
