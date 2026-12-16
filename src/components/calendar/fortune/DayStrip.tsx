'use client'

/** 7일 띠 — 오늘 카드의 'Next 7 days'와 시트의 'The days after'. */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDay } from '@/lib/calendar-engine/plain/plainTypes'
import { KIND_WORDS, dow3, longDate } from '@/lib/calendar-engine/plain/plainWords'
import { Icon } from './icons'
import { cx, kindClass } from './calendarView'
import styles from './FortuneCalendar.module.css'

/**
 * 띠 칸 낱말 — 긴 한 낱말은 soft hyphen 자리에서만 줄을 바꾼다('Ordi-nary', 'Un-even'). 칸이
 * 390px 에서 43px, 320px 에서 33px 라 그대로 두면 옆 칸 낱말과 붙어 읽혔다(리뷰 P4). 보이는 글만 —
 * 버튼 aria-label 은 원래 낱말.
 */
const SOFT: Readonly<Record<string, string>> = {
  Ordinary: 'Ordi\u00ADnary',
  Uneven: 'Un\u00ADeven',
}
const stripWord = (w: string) => SOFT[w] ?? w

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
          <span className={styles.sw} aria-hidden="true">
            {stripWord(KIND_WORDS[d.k].word[locale])}
          </span>
        </button>
      ))}
    </div>
  )
}
