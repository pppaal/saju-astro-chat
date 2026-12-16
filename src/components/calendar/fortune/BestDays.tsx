'use client'

/**
 * 이달의 좋은 날 — 다가오는 좋은 날 중 점수 상위 5개(날짜순). 다가오는 날이 5개보다 적을 때만
 * 지난 좋은 날로 채운다(뒤에, 흐리게) — 이달 좋은 날 .ics('오늘부터')와 같은 날들을 먼저 보인다
 * (review M7). + 'Find a good day for…' 묶음 칩.
 * 행의 활동 말은 그날 자기 Good for 목록에서 — 등급 줄(lead)보다 그날 주제 줄을 먼저(G7).
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { ActivityGroup, PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import {
  GROUP_WORDS,
  pastWord,
  relDay,
  say,
  shortDate,
  ui,
} from '@/lib/calendar-engine/plain/plainWords'
import { Icon } from './icons'
import { cx, isGood } from './calendarView'
import styles from './FortuneCalendar.module.css'

const GROUPS: ActivityGroup[] = ['work', 'people', 'learn', 'make']
const BEST_N = 5

export function BestDays({
  month: m,
  locale: L,
  todayIso,
  group,
  onGroup,
  onOpen,
}: {
  month: PlainMonth
  locale: AppLocale
  todayIso: string
  group: ActivityGroup | null
  onGroup: (g: ActivityGroup | null) => void
  onOpen: (iso: string, trigger?: HTMLElement | null) => void
}) {
  const goods = m.days.filter(isGood)
  let rows: Array<{ d: PlainDay; what: string }>
  let head: string
  let sub: string
  if (!group) {
    const byScore = (a: PlainDay, b: PlainDay) => b.score - a.score || a.d - b.d
    const up = goods
      .filter((d) => d.iso >= todayIso)
      .sort(byScore)
      .slice(0, BEST_N)
      .sort((a, b) => a.d - b.d)
    const past = goods
      .filter((d) => d.iso < todayIso)
      .sort(byScore)
      .slice(0, BEST_N - up.length)
      .sort((a, b) => a.d - b.d)
    const top = [...up, ...past]
    const used = new Set<string>()
    rows = top.map((d) => {
      const pick =
        d.good.find((g) => !g.band && !used.has(g.t)) ??
        d.good.find((g) => !used.has(g.t)) ??
        d.good[0]
      if (pick) used.add(pick.t)
      return { d, what: pick?.t ?? '' }
    })
    head = say.bestDaysTitle(m.name, L)
    sub = say.bestDaysSub(top.length, goods.length, L)
  } else {
    rows = goods
      .filter((d) => d.iso >= todayIso)
      .map((d) => ({ d, what: d.good.find((g) => g.g === group)?.t ?? '' }))
      .filter((r) => r.what)
    head = say.groupTitle(GROUP_WORDS[group][L], L)
    sub = rows.length ? say.groupSub(rows.length, m.name, L) : ''
  }

  return (
    <section className={cx(styles.card, styles.sec)} aria-labelledby="fc-best">
      <div className={styles.secH}>
        <h2 id="fc-best">{head}</h2>
        <span>{sub}</span>
      </div>
      {rows.length > 0 ? (
        <ul className={styles.blist}>
          {rows.map(({ d, what }) => {
            const past = d.iso < todayIso
            const when =
              d.iso === todayIso
                ? relDay(todayIso, d.iso, L)
                : past
                  ? pastWord(L)
                  : relDay(todayIso, d.iso, L)
            return (
              <li key={d.iso}>
                <button
                  type="button"
                  className={cx(styles.brow, past && styles.past)}
                  onClick={(e) => onOpen(d.iso, e.currentTarget)}
                >
                  <span className={styles.dt}>
                    {shortDate(d.iso, L)}
                    <small>
                      {when}
                      {d.k === 'best' ? ` · ${say.bestDayTag(L)}` : ''}
                    </small>
                  </span>
                  <Icon id={d.k} className={styles.ic} />
                  <span className={styles.what}>{what}</span>
                  <Icon id="right" className={cx(styles.ic, styles.go)} />
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className={styles.empty}>{say.groupEmpty(m.name, L)}</p>
      )}
      <p className={styles.findh}>{ui('findGoodDay', L)}</p>
      <div className={styles.chips} role="group" aria-label={ui('findGoodDay', L)}>
        {GROUPS.map((g) => (
          <button
            type="button"
            key={g}
            className={styles.chip}
            aria-pressed={group === g}
            onClick={() => onGroup(group === g ? null : g)}
          >
            {GROUP_WORDS[g][L]}
          </button>
        ))}
      </div>
      <p className={styles.small}>{ui('findNote', L)}</p>
    </section>
  )
}
