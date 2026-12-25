/**
 * 열쇠 줄 — 달 카드(MonthGrid)와 달력이 오기 전의 틀(CalendarFrame)이 같이 쓴다. 'use client' 를
 * 달지 않는다: 틀은 서버에서만 그려 자바스크립트 없이 바로 보인다.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import { KIND_WORDS, ui } from '@/lib/calendar-engine/plain/plainWords'
import { Icon } from './icons'
import { cx, iconClass, markClass } from './calendarView'
import styles from './FortuneCalendar.module.css'

export function KeyLine({
  locale: L,
  className,
  waiting = false,
}: {
  locale: AppLocale
  className?: string
  /** 표시가 아직 오는 중 — 빈칸이 'No mark' 라는 말은 숨기고 자리만 남긴다. */
  waiting?: boolean
}) {
  const items = (['good', 'best', 'easy'] as const).map((k) => [k, KIND_WORDS[k].word[L]] as const)
  return (
    <div className={cx(styles.keyLine, className)} role="list" aria-label={ui('keyAria', L)}>
      {items.map(([mark, label]) => (
        <span key={mark} className={styles.ki} role="listitem" data-mark={mark}>
          <i className={cx(styles.sw, markClass(mark))}>
            <Icon id={mark} className={cx(styles.ic, iconClass(mark))} />
          </i>
          {label}
        </span>
      ))}
      <span className={cx(styles.ki, waiting && styles.later)} role="listitem" data-mark="none">
        {ui('keyNone', L)}
      </span>
    </div>
  )
}
