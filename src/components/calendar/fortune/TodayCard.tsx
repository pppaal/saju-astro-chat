'use client'

/**
 * 오늘 카드(모바일 · 태블릿, 달 격자 위) — 오늘 등급 · 한 줄 · 'Why:' 한 문장 · 'What set today'
 * 10점 막대 · 다음 좋은 날. 첫 화면(390x844)에
 * 오늘 카드와 6줄 달 격자가 함께 들어가도록 짧게 둔다(audit F6): Good for · Try not to 와
 * 'Compared with your other days' 줄은 'Read today in full' 시트에(이 달 비교 문장은 달 카드 범례
 * 아래에도 있다), 7일 띠는 격자 아래 WeekAhead 로 옮겼다.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { relDay, say, shortDate, ui } from '@/lib/calendar-engine/plain/plainWords'
import { Icon } from './icons'
import { DayHero } from './DayRead'
import { WhatSet, WhyLine } from './EvidenceCard'
import { DayStrip } from './DayStrip'
import { cx, isGood, kindClass, nextDays, nextGoodIso, type DayIndex } from './calendarView'
import styles from './FortuneCalendar.module.css'

export function TodayCard({
  day,
  month,
  locale: L,
  todayIso,
  idx,
  onOpen,
}: {
  day: PlainDay
  month: PlainMonth
  locale: AppLocale
  todayIso: string
  idx: DayIndex
  onOpen: (iso: string, trigger?: HTMLElement | null) => void
}) {
  const ng = isGood(day) ? null : nextGoodIso(idx, todayIso, todayIso)
  return (
    <section
      className={cx(styles.card, styles.today, kindClass(day.k))}
      aria-label={ui('today', L)}
    >
      <div className={styles.todayH}>
        <p className={styles.eyebrow}>{say.todayEyebrow(todayIso, L)}</p>
        <button
          type="button"
          className={styles.linkbtn}
          onClick={(e) => onOpen(todayIso, e.currentTarget)}
        >
          {ui('readToday', L)} <Icon id="right" className={styles.ic} />
        </button>
      </div>
      <DayHero day={day} month={month} locale={L} as="h2" sub={false} />
      <p className={styles.line}>{day.line}</p>
      {day.ev && <WhyLine ev={day.ev} locale={L} />}
      {day.ev && <WhatSet sajuParts={day.ev.share.sajuParts} isToday locale={L} />}
      {ng && (
        <button
          type="button"
          className={styles.todayNext}
          onClick={(e) => onOpen(ng, e.currentTarget)}
        >
          <span className={styles.todayNextLab}>{ui('nextGoodDay', L)}</span>
          <span className={styles.todayNextVal}>
            <Icon id="good" className={styles.ic} />
            {shortDate(ng, L)} <small>· {relDay(todayIso, ng, L)}</small>
          </span>
          <Icon id="right" className={styles.ic} />
        </button>
      )}
    </section>
  )
}

/** 앞으로 7일 띠(모바일 · 태블릿) — 달 격자 아래. 받아 둔 날만. */
export function WeekAhead({
  locale: L,
  todayIso,
  idx,
  onOpen,
}: {
  locale: AppLocale
  todayIso: string
  idx: DayIndex
  onOpen: (iso: string, trigger?: HTMLElement | null) => void
}) {
  const strip = nextDays(idx, todayIso)
  if (!strip.length) return null
  return (
    <section className={cx(styles.card, styles.week)} aria-labelledby="fc-week">
      <div className={styles.stripH}>
        <h2 id="fc-week">{ui('next7', L)}</h2>
        <span>{ui('tapADay', L)}</span>
      </div>
      <DayStrip days={strip} locale={L} onOpen={onOpen} />
    </section>
  )
}
