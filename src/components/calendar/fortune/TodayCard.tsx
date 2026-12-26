'use client'

/**
 * 오늘 카드(휴대폰 · 태블릿, 달 격자 위 — 넓은 화면은 옆 패널이 오늘을 연다).
 *
 * 압축 달력(K1r2r3): 윗부분 전체가 버튼 하나(owner T4 — 화살표도 하나) — 날짜 칩(그려지는 표시의
 * 칠) · 이름(dayTitle) + 표시 · 회색 한 줄(그날의 이름 · 편한 시간, 둘 다 없으면 없음) · 오늘 할 일이나
 * 그만둘 일 하나 · 'Why:' 그 이유(둘 다 dayAnswer). 누르면 오늘 시트(day_open).
 * 버튼 안이라 제목은 글자(span) — 페이지 제목은 달 제목(#fc-mtitle, h1)이 맡는다.
 * A day whose kind is known stands here as its small picture and its name only: the big picture, the things to
 * do and the reasons are right under the month (DayFace). A day from an older row keeps its line and its reason.
 * 마지막 줄은 따로 된 형제 버튼 'Next good day: Sun, Dec 20' — 오늘이 좋은 날 · 최고의 날이 아닐 때만.
 * 판정은 하지 않는다 — 표시는 엔진 종류(k)에서만.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { dayAnswer } from '@/lib/calendar-engine/plain/dayAnswer'
import { say, shortDate, ui } from '@/lib/calendar-engine/plain/plainWords'
import { KindPicture } from '@/components/site/KindPicture'
import { Icon, MarkIcon } from './icons'
import { DateChip, DayNote, WhyLine } from './DayBits'
import { picturedActs } from './DayFace'
import { Press } from './Press'
import {
  cx,
  dayNote,
  dayTitle,
  drawnState,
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
  month,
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
  const title = dayTitle(day, L)
  const ng = isGood(day) ? null : nextGoodIso(idx, todayIso, todayIso)
  const { line, why } = dayAnswer(day, L, { isToday: day.iso === todayIso, lunarYearAnimal })
  const face = picturedActs(day)
  return (
    <section className={cx(styles.card, styles.todayCard)} aria-label={ui('today', L)}>
      <Press
        className={styles.tbtn}
        aria-label={say.todayAria(day.iso, title, L)}
        onClick={(e) => onOpen(day.iso, e.currentTarget)}
      >
        <span className={cx(styles.thead, face && styles.theadPic)}>
          {face ? (
            <KindPicture kind={face.kind!} young={face.young} state={mark} size="small" first />
          ) : (
            <DateChip day={day} isToday locale={L} />
          )}
          <span>
            {face && <span className={styles.tday}>{ui('today', L)}</span>}
            <span className={styles.vline}>
              <span className={styles.verdict}>{title}</span>
              <MarkIcon mark={mark} className={cx(styles.ic, styles.vicon, iconClass(mark))} />
            </span>
            <DayNote
              parts={dayNote(day, month, L, { window: false, todayIso })}
              className={styles.tnote}
            />
          </span>
          <Icon id="right" className={cx(styles.arrow, styles.chev)} />
        </span>
        {!face && (
          <>
            <span className={styles.say} data-engine-text="">
              {line}
            </span>
            {why && <WhyLine text={why} locale={L} as="span" />}
          </>
        )}
      </Press>
      {ng && <NextGoodButton iso={ng} locale={L} onOpen={onOpen} chevron={false} />}
    </section>
  )
}
