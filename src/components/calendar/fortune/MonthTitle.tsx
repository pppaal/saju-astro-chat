/** The name over the month: 'January 2027', '2027년 1월'. The year is grey in both languages. */
import type { AppLocale } from '@/i18n/localeSwitch'
import { monthName } from '@/lib/calendar-engine/plain/plainWords'
import styles from './FortuneCalendar.module.css'

export function MonthTitle({ y, m, locale }: { y: number; m: number; locale: AppLocale }) {
  const month = <span>{monthName(m, locale)}</span>
  return locale === 'ko' ? (
    <>
      <span className={styles.yr}>{y}년</span> {month}
    </>
  ) : (
    <>
      {month} <span className={styles.yr}>{y}</span>
    </>
  )
}
