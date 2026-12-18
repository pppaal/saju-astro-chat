'use client'

/**
 * 달 리포트 카드 — 제목은 개수(판정 단어 없음, clarity G4), 이달의 주제(월운 구간), 쉬어 갈 날,
 * 달력 메모, 좋은 날 한꺼번에 내 캘린더에 넣기, 'Share my month'(/r 링크 — 표시 · 짧은 글만),
 * 'Why does {month} read this way?' 접힘
 * (배경 줄 → 'For checking against an almanac').
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { say, shortDate, ui } from '@/lib/calendar-engine/plain/plainWords'
import { Icon } from './icons'
import { bestDayLeft, cx, isGood, monthPhase } from './calendarView'
import styles from './FortuneCalendar.module.css'

export function MonthReport({
  month: m,
  locale: L,
  todayIso,
  onOpen,
  onAddMonth,
  onShare,
  sharing = false,
}: {
  month: PlainMonth
  locale: AppLocale
  todayIso: string
  onOpen: (iso: string, trigger?: HTMLElement | null) => void
  onAddMonth: (isos: string[]) => void
  /** 'Share my month'(성장 계획 #5) — 내 달력에서만(예시 달은 넘기지 않는다). */
  onShare?: (month: PlainMonth) => void
  /** 링크를 만드는 중(버튼 잠금). */
  sharing?: boolean
}) {
  const c = m.counts
  // 이번 달은 남은 최고의 날만 부른다(지난 날 X, audit F6). 지난 달 · 앞 달은 엔진의 최고의 날.
  const now = monthPhase(m.ym, todayIso) === 'now'
  const bestIso = now
    ? bestDayLeft(m, todayIso)
    : m.best
      ? `${m.ym}-${String(m.best).padStart(2, '0')}`
      : null
  const easy = m.days.filter((d) => d.k === 'easy')
  const goodsLeft = m.days.filter((d) => isGood(d) && d.iso >= todayIso)
  const fromToday = todayIso.startsWith(m.ym)
  const isoOf = (d: number) => `${m.ym}-${String(d).padStart(2, '0')}`

  return (
    <section className={cx(styles.card, styles.sec, styles.report)} aria-labelledby="fc-report">
      <p className={styles.eyebrow}>{say.reportEyebrow(m.name, L)}</p>
      <h2 id="fc-report" className={cx(styles.title, styles.serif)}>
        {say.reportTitle(c.good, m.name, L)}
      </h2>
      <p className={styles.lead}>
        {say.reportLead(c, bestIso ? shortDate(bestIso, L) : null, L, now)}
      </p>

      <h3>{ui('monthAbout', L)}</h3>
      <div className={styles.rows}>
        {m.segs.map((s) => (
          <div className={styles.r} key={s.from}>
            <span className={styles.ra}>{s.label}</span>
            <span className={styles.rb}>
              {s.theme ? s.theme[0].toUpperCase() + s.theme.slice(1) : ''}
            </span>
          </div>
        ))}
      </div>
      {m.shift && <p className={styles.small}>{m.shift.text}</p>}

      <h3>{ui('easyDays', L)}</h3>
      <div className={styles.chips}>
        {easy.length ? (
          easy.map((d) => (
            <button
              type="button"
              key={d.iso}
              className={cx(styles.chip, d.iso < todayIso && styles.past)}
              onClick={(e) => onOpen(d.iso, e.currentTarget)}
            >
              <Icon id="easy" className={styles.ic} />
              {shortDate(d.iso, L).replace(',', '')}
            </button>
          ))
        ) : (
          <span className={styles.small}>{ui('noneThisMonth', L)}</span>
        )}
      </div>
      <p className={styles.small}>{ui('easyNote', L)}</p>

      {m.events.length > 0 && (
        <>
          <h3>{ui('onCalendar', L)}</h3>
          <div className={styles.rows}>
            {m.events.map((e) => (
              <div className={styles.r} key={`${e.kind}-${e.d}`}>
                <span className={styles.ra}>{shortDate(isoOf(e.d), L)}</span>
                <span className={styles.rb}>{e.text}</span>
              </div>
            ))}
          </div>
          <p className={styles.small}>{ui('publicDates', L)}</p>
        </>
      )}

      <button
        type="button"
        className={cx(styles.btn, styles.wide)}
        disabled={!goodsLeft.length}
        onClick={() => onAddMonth(goodsLeft.map((d) => d.iso))}
      >
        <Icon id="cal" className={styles.ic} />
        {say.addMonth(m.name, L)}
      </button>
      <p className={styles.small}>{say.addMonthNote(goodsLeft.length, fromToday, m.name, L)}</p>
      {onShare && (
        <>
          <button
            type="button"
            className={cx(styles.btn, styles.ghost, styles.wide)}
            data-share="month"
            disabled={sharing}
            aria-busy={sharing || undefined}
            onClick={() => onShare(m)}
          >
            <Icon id="share" className={styles.ic} />
            {sharing ? ui('shareMaking', L) : ui('shareMonth', L)}
          </button>
          <p className={styles.small}>{ui('shareNote', L)}</p>
        </>
      )}

      <details className={styles.fold}>
        <summary>
          {say.monthWhy(m.name, L)} <Icon id="right" className={styles.ic} />
        </summary>
        <div className={styles.whyb}>
          {m.background.length > 0 && (
            <>
              <h4>{ui('whyBackground', L)}</h4>
              <div className={styles.ladder}>
                {m.background.map((r) => (
                  <div className={styles.r} key={r.label}>
                    <span className={styles.ra}>{r.label}</span>
                    <span>{r.text}</span>
                  </div>
                ))}
              </div>
              <p className={styles.small}>{ui('backgroundNote', L)}</p>
            </>
          )}
          <h4>{ui('howMarks', L)}</h4>
          <p>{say.legendNote(m.name, L)}</p>
          {m.details.length > 0 && (
            <details className={styles.readers}>
              <summary>
                {ui('chartDetails', L)} <Icon id="right" className={styles.ic} />
              </summary>
              <dl>
                {m.details.map((r) => (
                  <div key={r.label} style={{ display: 'contents' }}>
                    <dt>{r.label}</dt>
                    <dd>{r.text}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </div>
      </details>
    </section>
  )
}
