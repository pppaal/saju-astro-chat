'use client'

import { Go } from './Go'
import { useHome } from './HomeFace'
import styles from './home.module.css'
import { useToday } from './useToday'
import { HOME_WORDS, homeDate } from './words'

/** From this many letters on, a line is set a step smaller, so that three rows are always enough. */
const LONG_LINE = 34

/** The blue band for somebody we know: today's own mark and sentence, word for word the calendar's. */
export function TodayFace() {
  const { day, locale } = useHome()
  const today = useToday()
  const w = HOME_WORDS[locale].calendar
  const known = today && today !== 'none' ? today : null
  // The date comes with the answer, so it can never belong to another day than the title.
  return (
    <>
      <p className={styles.day}>{homeDate(known?.date ?? day, locale)}</p>
      {today === 'none' ? (
        <h2>{w.line}</h2>
      ) : (
        <>
          <h2>{known?.title ?? w.waiting}</h2>
          <p
            className={
              known && known.line.length > LONG_LINE
                ? `${styles.line} ${styles.lineLong}`
                : styles.line
            }
            data-waiting={known ? undefined : ''}
          >
            {known ? wholeDate(known.line) : null}
          </p>
        </>
      )}
      <p className={styles.go}>
        <Go>{w.see}</Go>
      </p>
    </>
  )
}

/** "Thu, Jan 7." stays together. */
function wholeDate(line: string): string {
  return line.replace(/\w{3}, \w{3} \d+\.$/, (date) => date.replaceAll(' ', '\u00a0'))
}
