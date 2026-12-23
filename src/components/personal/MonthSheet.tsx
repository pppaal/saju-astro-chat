import type { SiteLocale } from '@/components/site/links'
import type { DayKind } from '@/lib/calendar-engine/plain/plainTypes'
import { dowHeads, drawnTitle, ui } from '@/lib/calendar-engine/plain/plainWords'
import { monthCells } from '@/lib/share/dayMarks'
import { DayMark, DayMarkShapes, markOf } from './DayMark'
import styles from './monthSheet.module.css'

export interface MonthSheetProps {
  locale: SiteLocale
  /** "December 2026" */
  title: string
  /** One kind per day, from the 1st on. */
  kinds: DayKind[]
  /** The weekday of the 1st, 0 is Sunday. */
  firstDow: number
}

/** A month on one sheet of paper: the days with the marks of the calendar, and what the marks mean. */
export function MonthSheet({ locale, title, kinds, firstDow }: MonthSheetProps) {
  return (
    <div className={styles.sheet} data-testid="share-month-grid">
      <DayMarkShapes />
      <h2 className={styles.month}>{title}</h2>
      <ul className={styles.key} aria-label={ui('keyAria', locale)}>
        {(['best', 'good', 'easy'] as const).map((mark) => (
          <li key={mark}>
            <DayMark mark={mark} />
            {drawnTitle(mark, locale)}
          </li>
        ))}
        <li>{ui('keyNone', locale)}</li>
      </ul>
      <table className={styles.days} aria-label={title}>
        <thead>
          <tr>
            {dowHeads(locale).map((day) => (
              <th key={day} scope="col">
                {day}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthCells(kinds, firstDow).map((week, w) => (
            <tr key={w}>
              {week.map((cell, i) => {
                if (!cell) return <td key={i} />
                const mark = markOf(cell.k)
                return (
                  <td key={i} data-mark={cell.k}>
                    {mark === 'best' && <Ring />}
                    <b>{cell.d}</b>
                    {mark && <DayMark mark={mark} size={22} label={drawnTitle(cell.k, locale)} />}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The circle a hand draws around the one best day. */
function Ring() {
  return (
    <svg className={styles.ring} viewBox="0 0 56 62" aria-hidden="true" focusable="false">
      <path d="M31 2.4C17 .6 4.3 12.5 2.9 28.6c-1.4 16.7 8.7 30.5 23.9 31.2 14.8.7 26.3-12 26.7-28.3C53.9 15.3 44 3.6 27.5 3.2" />
    </svg>
  )
}
