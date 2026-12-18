'use client'

/**
 * 달 카드 — 일요일부터 시작하는 진짜 달력 격자. 모바일 첫 화면에 격자가 다 보인다.
 * 칸: 날짜 숫자(오늘은 채운 원, 고른 날은 테) + 표시 아이콘(모바일은 아이콘만, 넓은 화면은
 * 아이콘 + 말). 지난 날은 흐리게. 달 위상 · 절기는 모서리 점, 공휴일은 작은 글자.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { ActivityGroup, PlainEvent, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import {
  KIND_WORDS,
  addMonths,
  dowHeads,
  longDate,
  monthName,
  say,
  ui,
} from '@/lib/calendar-engine/plain/plainWords'
import { Icon } from './icons'
import { bestDayLeft, cx, isGood, kindClass, monthPhase } from './calendarView'
import styles from './FortuneCalendar.module.css'

export interface MonthGridProps {
  month: PlainMonth
  locale: AppLocale
  todayIso: string
  zone: string
  selected: string | null
  /** 사용자가 고른 게 아닌 기본 선택(오늘 · 최고의 날) — 모바일에선 테두리를 그리지 않는다. */
  selectedQuiet?: boolean
  group: ActivityGroup | null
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

export function MonthGrid(p: MonthGridProps) {
  const { month: m, locale: L, todayIso } = p
  const inMonth = todayIso.startsWith(m.ym)
  const bestIso = m.best ? `${m.ym}-${String(m.best).padStart(2, '0')}` : null
  // 머리줄은 지난 날을 부르지 않는다(audit F6): 이번 달은 '남은 최고의 날', 앞 달은 개수 + 최고의
  // 날, 지난 달은 개수만.
  const phase = monthPhase(m.ym, todayIso)
  const left = phase === 'now' ? bestDayLeft(m, todayIso) : null
  const nextName = monthName(Number(addMonths(m.ym, 1).slice(5)), L)
  const kinds = new Set(m.events.map((e) => e.kind))
  const blanks = Array.from({ length: m.firstDow }, (_, i) => i)

  return (
    <section className={cx(styles.card, styles.cal)} aria-labelledby="fc-mtitle">
      <div className={styles.mhead}>
        <h1 id="fc-mtitle" className={styles.serif} aria-live="polite">
          <span className={styles.mname}>{m.name}</span> <span className={styles.yr}>{m.y}</span>
        </h1>
        {!inMonth && (
          <button type="button" className={styles.todaybtn} onClick={p.onToday}>
            {ui('today', L)}
          </button>
        )}
        <button
          type="button"
          className={styles.navbtn}
          aria-label={ui('prevMonth', L)}
          aria-disabled={!p.canPrev}
          aria-busy={p.loading || undefined}
          onClick={p.onPrev}
        >
          <Icon id="left" className={styles.ic} />
        </button>
        <button
          type="button"
          className={styles.navbtn}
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
      <p className={styles.mline}>
        {phase !== 'now' ? (
          <>
            <b>{say.goodDaysCount(m.counts.good, L)}</b>
            {phase === 'future' && bestIso && <> · {say.bestDayIs(bestIso, L)}</>}
          </>
        ) : left ? (
          <>
            {ui('bestLeft', L)} <b>{say.bestLeftDate(left, todayIso, L)}</b>
          </>
        ) : (
          <>
            <b>{say.noGoodLeft(m.name, L)}</b>
            {p.canNext && (
              <>
                {' '}
                <button
                  type="button"
                  className={styles.mlineBtn}
                  onClick={p.onNext}
                  onPointerEnter={p.onNextIntent}
                  onFocus={p.onNextIntent}
                >
                  {say.seeMonth(nextName, L)}
                </button>
              </>
            )}
          </>
        )}{' '}
        {/* '·' 도 시간대와 한 덩어리(줄바꿈 없음) — 줄 끝에 '·' 만 남지 않게. */}
        <span className={styles.zoneTag}>· {say.zoneTime(p.zone, L)}</span>
      </p>
      <p className={styles.keyline}>
        <span>
          <Icon id="good" className={styles.ic} />
          {ui('keyGood', L)}
        </span>
        <span>
          <Icon id="easy" className={styles.ic} />
          {ui('keyEasy', L)}
        </span>
        <span>{ui('keyLine', L)}</span>
      </p>
      {p.status && (
        <p className={styles.status} role="status">
          {p.status}
        </p>
      )}
      <div className={styles.dow} aria-hidden="true">
        {dowHeads(L).map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div
        className={styles.grid}
        role="group"
        aria-label={`${m.name} ${m.y}`}
        aria-busy={p.loading}
        data-rows={Math.ceil((m.firstDow + m.days.length) / 7)}
      >
        {blanks.map((i) => (
          <div key={`b${i}`} className={cx(styles.cell, styles.blank)} aria-hidden="true" />
        ))}
        {m.days.map((d) => {
          const isToday = d.iso === todayIso
          const past = d.iso < todayIso
          const evs = m.events.filter((e) => e.d === d.d)
          const marks = evs.filter(
            (e): e is PlainEvent & { kind: 'new' | 'full' | 'season' } => e.kind !== 'holiday'
          )
          const hol = evs.find((e) => e.kind === 'holiday')
          const dimmed =
            p.group !== null && !(isGood(d) && !past && d.good.some((g) => g.g === p.group))
          const label = [
            `${longDate(d.iso, L)}: ${KIND_WORDS[d.k].title[L]}${isToday ? ` (${ui('today', L).toLowerCase()})` : past ? ` (${ui('pastSr', L)})` : ''}`,
            ...evs.map((e) => e.label.replace(/\u00AD/g, '')),
          ].join('. ')
          return (
            <button
              type="button"
              key={d.iso}
              data-iso={d.iso}
              className={cx(
                styles.cell,
                kindClass(d.k),
                isToday && styles.isToday,
                past && styles.isPast,
                p.selected === d.iso && styles.isSel,
                p.selected === d.iso && p.selectedQuiet && styles.selQuiet,
                dimmed && styles.dimmed
              )}
              aria-label={label}
              aria-current={isToday ? 'date' : undefined}
              onClick={(e) => p.onOpen(d.iso, e.currentTarget)}
            >
              <span className={styles.num}>{d.d}</span>
              <span className={styles.row2}>
                <Icon id={d.k} className={cx(styles.ic, styles.mk)} />
                <span className={styles.word}>{KIND_WORDS[d.k].word[L]}</span>
              </span>
              {hol && <span className={styles.hol}>{hol.label}</span>}
              {marks.length > 0 && (
                <span className={styles.ev} aria-hidden="true">
                  {marks.map((e) => (
                    <Icon key={e.kind} id={e.kind} className={styles.ic} />
                  ))}
                  {marks.map((e) => (
                    <em key={`w-${e.kind}`} className={styles.evw}>
                      {e.label}
                    </em>
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <ul className={styles.legend} aria-label={L === 'ko' ? '표시' : 'Key'}>
        {(
          [
            ['good', m.counts.good],
            ['mixed', m.counts.mixed],
            ['ordinary', m.counts.ordinary],
            ['easy', m.counts.easy],
            ['best', null],
          ] as const
        ).map(([k, n]) => (
          <li key={k} data-kind={k}>
            <Icon id={k} className={styles.ic} />
            {k === 'best' ? KIND_WORDS.best.title[L] : KIND_WORDS[k].word[L]}
            {n !== null && <b>{n}</b>}
          </li>
        ))}
      </ul>
      {kinds.size > 0 && (
        <ul className={cx(styles.legend, styles.legendMinor)}>
          {kinds.has('new') && (
            <li>
              <Icon id="new" className={styles.ic} />
              {ui('newMoon', L)}
            </li>
          )}
          {kinds.has('full') && (
            <li>
              <Icon id="full" className={styles.ic} />
              {ui('fullMoon', L)}
            </li>
          )}
          {kinds.has('season') && (
            <li>
              <Icon id="season" className={styles.ic} />
              {ui('seasonLegend', L)}
            </li>
          )}
        </ul>
      )}
      <p className={styles.legnote}>{say.legendNote(m.name, L)}</p>
    </section>
  )
}
