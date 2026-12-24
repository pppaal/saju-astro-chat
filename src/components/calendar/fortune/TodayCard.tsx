'use client'

/**
 * 오늘 카드(휴대폰 · 태블릿, 달 격자 위 — 넓은 화면은 옆 패널이 오늘을 연다).
 *
 * 압축 달력(K1r2r3): 윗부분 전체가 버튼 하나(owner T4 — 화살표도 하나) — 날짜 칩(그려지는 표시의
 * 칠) · 이름(drawnTitle) + 표시 · 들쭉날쭉한 날이면 'The day can swing.' · 한 줄(lineParts.rest,
 * 없으면 line) · 'Why:' 한 문장(because.short, 화면 풀이 gloss). 누르면 오늘 시트(day_open).
 * 버튼 안이라 제목은 글자(span) — 페이지 제목은 달 제목(#fc-mtitle, h1)이 맡는다.
 * 마지막 줄은 따로 된 형제 버튼 'Next good day: Sun, Dec 20' — 오늘이 좋은 날 · 최고의 날이 아닐 때만.
 * 판정은 하지 않는다 — 표시는 엔진 종류(k)에서만.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { gloss, say, shortDate, ui } from '@/lib/calendar-engine/plain/plainWords'
import { Icon, MarkIcon } from './icons'
import { DateChip, WhyLine } from './DayRead'
import { Press } from './Press'
import {
  cx,
  drawnState,
  drawnTitle,
  iconClass,
  isGood,
  nextGoodIso,
  type DayIndex,
} from './calendarView'
import styles from './FortuneCalendar.module.css'

/** 'Next good day: Sun, Dec 20 >' — 오늘 카드와 넓은 화면 패널이 같이 쓴다. */
export function NextGoodButton({
  iso,
  locale: L,
  onOpen,
  className,
  chevron = true,
}: {
  iso: string
  locale: AppLocale
  onOpen: (iso: string, trigger?: HTMLElement | null) => void
  className?: string
  /** 오늘 카드 안에서는 false — 카드의 꺾쇠는 위 버튼 하나뿐이다 (owner T4). */
  chevron?: boolean
}) {
  return (
    <Press
      className={cx(styles.ng, className)}
      data-next-good={iso}
      onClick={(e) => onOpen(iso, e.currentTarget)}
    >
      <Icon id="good" className={cx(styles.ic, iconClass('good'))} />
      <span>
        {say.nextGoodLead(L)} <b>{shortDate(iso, L)}</b>
      </span>
      {chevron && <Icon id="right" className={cx(styles.arrow, styles.chev)} />}
    </Press>
  )
}

export function TodayCard({
  day,
  locale: L,
  todayIso,
  idx,
  lunarYearAnimal,
  onOpen,
}: {
  day: PlainDay
  month: PlainMonth
  locale: AppLocale
  todayIso: string
  idx: DayIndex
  lunarYearAnimal?: string
  onOpen: (iso: string, trigger?: HTMLElement | null) => void
}) {
  const mark = drawnState(day.k)
  const title = drawnTitle(day.k, L)
  const ng = isGood(day) ? null : nextGoodIso(idx, todayIso, todayIso)
  const g = (s: string) => gloss(s, L, { lunarYearAnimal })
  const say1 = day.lineParts?.rest ?? day.line
  const why = day.ev ? (day.ev.because.short ?? day.ev.because.text) : null
  return (
    <section className={cx(styles.card, styles.todayCard)} aria-label={ui('today', L)}>
      <Press
        className={styles.tbtn}
        aria-label={say.todayAria(day.iso, title, L)}
        onClick={(e) => onOpen(day.iso, e.currentTarget)}
      >
        <span className={styles.thead}>
          <DateChip day={day} isToday locale={L} />
          <span>
            <span className={styles.vline}>
              <span className={styles.verdict}>{title}</span>
              <MarkIcon mark={mark} className={cx(styles.ic, styles.vicon, iconClass(mark))} />
            </span>
            {day.k === 'mixed' && <span className={styles.tnote}>{ui('canSwing', L)}</span>}
          </span>
          <Icon id="right" className={cx(styles.arrow, styles.chev)} />
        </span>
        <span className={styles.say} data-engine-text="">
          {g(say1)}
        </span>
        {why && <WhyLine text={g(why)} locale={L} as="span" />}
      </Press>
      {ng && <NextGoodButton iso={ng} locale={L} onOpen={onOpen} chevron={false} />}
    </section>
  )
}
