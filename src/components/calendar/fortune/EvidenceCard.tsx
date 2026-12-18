'use client'

/**
 * 하루의 '왜' — 한 줄 바로 아래 'Why:' 한 문장(WhyLine)과 'What set today' 10점 막대(WhatSet),
 * 그 아래 접힘 'See every reason' 안의 근거 카드(EvidenceCard, cal4 plan §1).
 *
 * 근거 카드: 판정 한 줄 → 올림 · 내림 막대(고정 척도 26, 숫자 없음) → 내 사주에서(많아야 셋) →
 * 점성에서(점수에 든 가장 높은 항목, 없으면 'Not in the mark'). 몫 문장('About 9 of 10 parts
 * saju')은 10점 막대가 대신하고, 문장은 접힘 'How the mark was set' 에만 남는다. 이유 칩은
 * <button> — 누르면 'Why this day?' 와 'For checking against an almanac' 접힘을 열고 그 줄로
 * 스크롤해 강조한다(onDetail).
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainEvidence, PlainReason } from '@/lib/calendar-engine/plain/plainTypes'
import {
  BAL_SCALE,
  barWidth,
  say,
  tagWords,
  ui,
  verdictWords,
} from '@/lib/calendar-engine/plain/plainWords'
import { Icon } from './icons'
import { cx } from './calendarView'
import styles from './FortuneCalendar.module.css'

/** 접힘 막대 — 한쪽당 고정 18. 카드 막대 척도(BAL_SCALE 26)는 plainWords 에 — 판정도 읽는다. */
export const BAR_SCALE = 18
export const barPct = (x: number, scale: number) => `${barWidth(x, scale)}%`

const TAG_CLASS = { lift: styles.tLift, pull: styles.tPull, mix: styles.tMix } as const
export const tagClass = (r: Pick<PlainReason, 'tag'>) => TAG_CLASS[r.tag.dir]

function ReasonRow({
  r,
  lead,
  more,
  locale: L,
  onDetail,
}: {
  r: PlainReason
  lead: boolean
  more?: string
  locale: AppLocale
  onDetail: (key: string) => void
}) {
  const tag = tagWords(r.tag, L)
  const mean = lead && r.mean ? (more ? `${r.mean} ${more}` : r.mean) : null
  return (
    <li className={cx(styles.evRow, tagClass(r))}>
      <button
        type="button"
        className={cx(styles.fact, !lead && styles.minor)}
        aria-label={`${r.text}${r.when ? `, ${r.when}` : ''}. ${tag}. ${ui('evShowDetails', L)}`}
        onClick={() => onDetail(r.key)}
      >
        <span>{r.text}</span>
        {r.when && <span className={styles.whenx}> · {r.when}</span>}
      </button>
      <span className={styles.tag}>{tag}</span>
      {mean && <p className={styles.mean}>{mean}</p>}
    </li>
  )
}

/**
 * 'Why: In saju, … is a big lift; … adds a small pull.' — 카드가 이미 고른 사주 줄 하나와 점성 줄을
 * 말 표로 옮긴 한 문장(엔진 판단 그대로, 22 낱말 이하). 'today' 를 쓰지 않아 지난 날에도 그대로.
 */
export function WhyLine({ ev, locale: L }: { ev: PlainEvidence; locale: AppLocale }) {
  return (
    <p className={styles.whyLine}>
      <b>{ui('whyLine', L)}</b> {ev.because.text}
    </p>
  )
}

/**
 * 'What set today: Korean saju 9 ●●●●●●●●●○ 1 planets' — 몫 문장과 같은 sajuParts(같은 반올림).
 * 점 옆의 두 수가 열 개를 나눈 몫이라는 걸 보인다(점만 있으면 '10점 만점에 9' 같은 점수로 읽히고,
 * 열 개가 다 찬 날은 비교할 빈 점도 없다). 끝말 · 수 · 점 · 수 · 끝말은 한 덩어리로 줄이 바뀌지 않아
 * 'planets' 가 혼자 다음 줄로 가지 않는다. 읽기 프로그램에는 한 줄 이름(say.whatSetAria)으로.
 */
export function WhatSet({
  sajuParts,
  isToday,
  locale: L,
}: {
  sajuParts: number
  isToday: boolean
  locale: AppLocale
}) {
  const label = ui(isToday ? 'whatSetToday' : 'whatSetDay', L)
  return (
    <div className={styles.whatSet} role="img" aria-label={say.whatSetAria(label, sajuParts, L)}>
      <span className={styles.wsLab} aria-hidden="true">
        {label}:
      </span>
      <span className={styles.wsBar} aria-hidden="true">
        <span className={styles.wsEnd}>{ui('dotSaju', L)}</span>
        <b className={styles.wsN}>{sajuParts}</b>
        <span className={styles.dots} data-saju={sajuParts}>
          {Array.from({ length: 10 }, (_, k) => (
            <i key={k} className={k < sajuParts ? styles.dotSaju : styles.dotAstro} />
          ))}
        </span>
        <b className={styles.wsN}>{10 - sajuParts}</b>
        <span className={styles.wsEnd}>{ui('dotPlanets', L)}</span>
      </span>
    </div>
  )
}

export function EvidenceCard({
  ev,
  locale: L,
  onDetail,
}: {
  ev: PlainEvidence
  locale: AppLocale
  onDetail: (key: string) => void
}) {
  const v = verdictWords(ev, L)
  return (
    // 이름은 눈에 보이는 접힘 제목('See every reason')과 같게 — 보이지 않는 'Why this mark' 를 읽지 않게.
    <section className={styles.evCard} aria-label={ui('seeEvery', L)}>
      <p className={styles.verdict}>
        {v.text}
        {v.sub && (
          <>
            {' '}
            <span className={styles.vsub}>{v.sub}</span>
          </>
        )}
      </p>
      <div
        className={styles.bal}
        role="img"
        aria-label={say.evBalance(ev.balance.lift, ev.balance.pull, L)}
      >
        <span className={styles.bl}>{ui('evLifts', L)}</span>
        <span className={cx(styles.track, styles.trackLift)}>
          <i style={{ width: barPct(ev.balance.lift, BAL_SCALE) }} />
        </span>
        <span className={styles.bl}>{ui('evPulls', L)}</span>
        <span className={cx(styles.track, styles.trackPull)}>
          <i style={{ width: barPct(ev.balance.pull, BAL_SCALE) }} />
        </span>
      </div>
      <div className={styles.evSec}>
        <p className={styles.evLab}>
          <Icon id="pillars" className={styles.ic} />
          {ui('evFromSaju', L)}
        </p>
        <ul className={styles.evRows}>
          {ev.saju.map((r, i) => (
            <ReasonRow key={r.key} r={r} lead={i === 0} locale={L} onDetail={onDetail} />
          ))}
        </ul>
      </div>
      <div className={styles.evSec}>
        <p className={styles.evLab}>
          <Icon id="orbit" className={styles.ic} />
          {ui('evFromAstro', L)}
        </p>
        <ul className={styles.evRows}>
          {ev.astro ? (
            <ReasonRow r={ev.astro} lead more={ev.astroMore} locale={L} onDetail={onDetail} />
          ) : (
            <li className={cx(styles.evRow, styles.tNone)}>
              <span className={cx(styles.fact, styles.minor, styles.factStatic)}>
                {ui('evNoAstro', L)}
              </span>
              <span className={styles.tag}>{ui('evNotInMark', L)}</span>
              <p className={styles.mean}>
                {ui(ev.astroNone === 'none' ? 'evNoAstroNone' : 'evNoAstroSmall', L)}
              </p>
            </li>
          )}
        </ul>
      </div>
    </section>
  )
}
