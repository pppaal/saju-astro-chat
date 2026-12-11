'use client'

/** 오늘 카드(모바일) — 오늘 등급 · 한 줄 · Good for 둘 · Try not to 하나 · 다음 좋은 날 · 7일 띠. */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { relDay, say, shortDate, ui } from '@/lib/calendar-engine/plain/plainWords'
import { Icon } from './icons'
import { DayHero } from './DayRead'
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
  const strip = nextDays(idx, todayIso)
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
      <DayHero day={day} month={month} locale={L} as="h2" />
      <p className={styles.line}>{day.line}</p>
      <dl className={styles.mini}>
        {day.good.length > 0 && (
          <div>
            <dt>{ui('goodFor', L)}</dt>
            <dd>
              {day.good
                .slice(0, 2)
                .map((g) => g.t)
                .join(' · ')}
            </dd>
          </div>
        )}
        {day.tryNot.length > 0 && (
          <div>
            <dt>{ui('tryNot', L)}</dt>
            <dd>{day.tryNot[0]}</dd>
          </div>
        )}
        {ng && (
          <div>
            <dt>{ui('nextGood', L)}</dt>
            <dd>
              {shortDate(ng, L)} · {relDay(todayIso, ng, L)}
            </dd>
          </div>
        )}
      </dl>
      {strip.length > 0 && (
        <>
          <div className={styles.stripH}>
            <h3>{ui('next7', L)}</h3>
            <span>{ui('tapADay', L)}</span>
          </div>
          <DayStrip days={strip} locale={L} onOpen={onOpen} />
        </>
      )}
    </section>
  )
}
