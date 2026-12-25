/** Small parts of a day that the Today card, the look of a day and its window share. */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDay } from '@/lib/calendar-engine/plain/plainTypes'
import { dow3, ui } from '@/lib/calendar-engine/plain/plainWords'
import { cx, drawnState, markClass } from './calendarView'
import styles from './FortuneCalendar.module.css'

/** 날짜 칩 — 위 띠(오늘이면 'Today', 아니면 요일) + 날짜 숫자, 그려지는 표시로 칠한다. 읽기는 건너뛴다. */
export function DateChip({
  day,
  isToday,
  locale: L,
}: {
  day: PlainDay
  isToday: boolean
  locale: AppLocale
}) {
  return (
    <span className={cx(styles.chip, markClass(drawnState(day.k)))} aria-hidden="true">
      <span className={styles.cb}>{isToday ? ui('today', L) : dow3(day.iso, L)}</span>
      <span className={styles.cn}>{day.d}</span>
    </span>
  )
}

/**
 * 'New Year’s Day · best 9 am–3 pm' — 회색 줄(calendarView.dayNote). 조각은 저마다 한 덩어리로 다음 줄로
 * 넘어가고, 줄 첫머리에는 점이 서지 않는다(CSS). 조각이 없으면 그리지 않는다.
 */
export function DayNote({ parts, className }: { parts: string[]; className?: string }) {
  if (parts.length === 0) return null
  return (
    <span className={cx(styles.note, className)}>
      <span className={styles.parts} data-engine-text="">
        {parts.map((p, i) => (
          <span key={p} className={styles.part}>
            {i > 0 && <span className={styles.dot}> · </span>}
            {p}
          </span>
        ))}
      </span>
    </span>
  )
}

/**
 * 'Why: It’s a Rooster day. …' — 한 문장(dayAnswer · acts.mark 의 글 그대로).
 * data-engine-text: 엔진이 낸 문장(화면 풀이만 거친 것) 표시 — e2e 낱말 예산이 날마다 바뀌는 이 글과
 * 화면 말(라벨)을 나눠 센다.
 */
export function WhyLine({
  text,
  locale: L,
  as = 'p',
  label = 'whyLine',
}: {
  text: string
  locale: AppLocale
  as?: 'p' | 'span'
  label?: 'whyLine' | 'whyNoMark' | 'whyMark'
}) {
  const T = as
  return (
    <T className={styles.why}>
      <b>{ui(label, L)}</b> <span data-engine-text="">{text}</span>
    </T>
  )
}
