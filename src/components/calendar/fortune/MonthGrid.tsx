'use client'

/**
 * 달 카드 — 일요일부터 시작하는 진짜 달력 격자(압축 달력 K1r2r3). 휴대폰 첫 화면에 격자가 다 보인다.
 *
 * 칸: 날짜 숫자 + 그려지는 표시 하나 — 해(좋음, 따뜻한 칠) · 별(최고, 따로 된 진한 칠 — owner T1,
 * 모양으로도 다르다) · 구름(쉬어 가기, 차가운 칠). mixed · ordinary 는 표시 · 칠 없음(읽기 이름은
 * 'In-between day'). 오늘은 숫자를 채운 원. 지난 날은 칠을 빼고 숫자 · 표시를 흐린 회색으로 — 표시는
 * 남긴다(owner T2). 칸에는 공휴일 글자 · 달 모서리 점이 없다(시트의 등급 줄 · 'Hours and dates' 로).
 *
 * 표시는 엔진에서만: data-k 는 엔진 종류(PlainDay.k), data-mark 는 그려지는 표시(drawnState(k)).
 * 열쇠 줄은 한 줄(4 항목, 360px 에서도 줄바꿈 없음 — owner T6).
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { KIND_WORDS, dowHeads, longDate, ui } from '@/lib/calendar-engine/plain/plainWords'
import { Icon, MarkIcon } from './icons'
import { cx, drawnState, drawnTitle, holidayOf, iconClass, markClass } from './calendarView'
import styles from './FortuneCalendar.module.css'

export interface MonthGridProps {
  month: PlainMonth
  locale: AppLocale
  todayIso: string
  selected: string | null
  /** 사용자가 고른 게 아닌 기본 선택(오늘 · 최고의 날) — 휴대폰에선 테두리를 그리지 않는다. */
  selectedQuiet?: boolean
  loading: boolean
  status: string | null
  canPrev: boolean
  canNext: boolean
  onPrev: () => void
  onNext: () => void
  onNextIntent: () => void
  onToday: () => void
  onOpen: (iso: string, trigger?: HTMLElement | null) => void
}

/** 열쇠 줄 — 달 카드와 처음 온 /calendar 의 예시 달(SamplePeek)이 같이 쓴다. */
export function KeyLine({ locale: L, className }: { locale: AppLocale; className?: string }) {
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
      <span className={styles.ki} role="listitem" data-mark="none">
        {ui('keyNone', L)}
      </span>
    </div>
  )
}

/** 칸의 읽기 이름 — 'Friday, December 18, today: In-between day, Christmas'. */
export function cellLabel(
  iso: string,
  title: string,
  isToday: boolean,
  past: boolean,
  holiday: string | null,
  L: AppLocale
): string {
  const when = isToday ? `, ${ui('today', L).toLowerCase()}` : past ? `, ${ui('pastSr', L)}` : ''
  return `${longDate(iso, L)}${when}: ${title}${holiday ? `, ${holiday}` : ''}`
}

export function MonthGrid(p: MonthGridProps) {
  const { month: m, locale: L, todayIso } = p
  const inMonth = todayIso.startsWith(m.ym)
  const blanks = Array.from({ length: m.firstDow }, (_, i) => i)
  const dows = dowHeads(L)

  return (
    <section className={cx(styles.card, styles.monthCard)} aria-labelledby="fc-mtitle">
      <div className={styles.mhead}>
        <h1 id="fc-mtitle" className={styles.mtitle} aria-live="polite">
          <span className={styles.mname}>{m.name}</span> <span className={styles.yr}>{m.y}</span>
        </h1>
        {!inMonth && (
          <button type="button" className={styles.todaybtn} onClick={p.onToday}>
            {ui('today', L)}
          </button>
        )}
        <button
          type="button"
          className={styles.iconbtn}
          aria-label={ui('prevMonth', L)}
          aria-disabled={!p.canPrev}
          aria-busy={p.loading || undefined}
          onClick={p.onPrev}
        >
          <Icon id="left" className={styles.ic} />
        </button>
        <button
          type="button"
          className={styles.iconbtn}
          aria-label={ui('nextMonth', L)}
          aria-disabled={!p.canNext}
          aria-busy={p.loading || undefined}
          onClick={p.onNext}
          onPointerEnter={p.onNextIntent}
          onFocus={p.onNextIntent}
        >
          <Icon id="right" className={styles.ic} />
        </button>
      </div>
      <KeyLine locale={L} />
      {p.status && (
        <p className={styles.status} role="status">
          {p.status}
        </p>
      )}
      <div
        className={styles.grid}
        role="group"
        aria-label={`${m.name} ${m.y}`}
        aria-busy={p.loading}
        data-rows={Math.ceil((m.firstDow + m.days.length) / 7)}
      >
        {dows.map((d, i) => (
          <span key={`w${i}`} className={styles.wd} aria-hidden="true">
            {L === 'ko' ? d : d.charAt(0)}
          </span>
        ))}
        {blanks.map((i) => (
          <span key={`b${i}`} className={styles.blank} aria-hidden="true" />
        ))}
        {m.days.map((d) => {
          const isToday = d.iso === todayIso
          const past = d.iso < todayIso
          const mark = drawnState(d.k)
          const sel = p.selected === d.iso
          return (
            <button
              type="button"
              key={d.iso}
              data-iso={d.iso}
              data-k={d.k}
              data-mark={mark}
              className={cx(
                styles.cell,
                markClass(mark),
                isToday && styles.isToday,
                past && styles.isPast,
                sel && styles.isSel,
                sel && p.selectedQuiet && styles.selQuiet
              )}
              aria-label={cellLabel(d.iso, drawnTitle(d.k, L), isToday, past, holidayOf(m, d.d), L)}
              aria-current={isToday ? 'date' : undefined}
              onClick={(e) => p.onOpen(d.iso, e.currentTarget)}
            >
              <span className={styles.num}>{d.d}</span>
              <MarkIcon mark={mark} className={cx(styles.ic, styles.ci, iconClass(mark))} />
            </button>
          )
        })}
      </div>
      <p className={styles.mnote}>{ui('tapWhy', L)}</p>
    </section>
  )
}
