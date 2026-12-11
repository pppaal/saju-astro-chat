'use client'

/** 7일 띠 — 오늘 카드의 'Next 7 days'와 시트의 'The days after'. */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDay } from '@/lib/calendar-engine/plain/plainTypes'
import { KIND_WORDS, dow3, longDate } from '@/lib/calendar-engine/plain/plainWords'
import { Icon } from './icons'
import { cx, kindClass } from './calendarView'
import styles from './FortuneCalendar.module.css'

export function DayStrip({
  days,
  locale,
  onOpen,
}: {
  days: PlainDay[]
  locale: AppLocale
  onOpen: (iso: string, trigger?: HTMLElement | null) => void
}) {
  if (!days.length) return null
  return (
    <div className={styles.strip}>
      {days.map((d) => (
        <button
          type="button"
          key={d.iso}
          className={cx(styles.sday, kindClass(d.k))}
          aria-label={`${longDate(d.iso, locale)}: ${KIND_WORDS[d.k].title[locale]}`}
          onClick={(e) => onOpen(d.iso, e.currentTarget)}
        >
          <span className={styles.dw}>{dow3(d.iso, locale)}</span>
          <span className={styles.dn}>{d.d}</span>
          <Icon id={d.k} className={styles.ic} />
          <span className={styles.sw}>{KIND_WORDS[d.k].word[locale]}</span>
        </button>
      ))}
    </div>
  )
}
