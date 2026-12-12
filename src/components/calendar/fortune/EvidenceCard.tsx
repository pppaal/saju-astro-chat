'use client'

/**
 * 'Why this mark' — 하루 시트의 한 줄 바로 아래 근거 카드(cal4 plan §1, 프로토타입 card()).
 *
 * 판정 한 줄 → 올림 · 내림 막대(고정 척도 26, 숫자 없음) → 내 사주에서(많아야 둘) → 점성에서
 * (점수에 든 가장 높은 항목, 없으면 'Not in the mark') → 몫(10칸 + 문장). 이유 칩은 <button> —
 * 누르면 'Why this day?' 와 Chart details 를 열고 그 줄로 스크롤해 강조한다(onDetail).
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainEvidence, PlainReason } from '@/lib/calendar-engine/plain/plainTypes'
import { say, tagWords, ui, verdictWords } from '@/lib/calendar-engine/plain/plainWords'
import { Icon } from './icons'
import { cx } from './calendarView'
import styles from './FortuneCalendar.module.css'

/** 카드 막대 — 표본 달에서 한쪽 합이 가장 큰 날이 24.5 쯤이라 26 으로 고정(날마다 같은 척도). */
export const BAL_SCALE = 26
/** 접힘 막대 — 한쪽당 고정 18. */
export const BAR_SCALE = 18
export const barPct = (x: number, scale: number) =>
  `${Math.max(2, Math.min(100, Math.round((x / scale) * 100)))}%`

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

export function ShareBlocks({ sajuParts }: { sajuParts: number }) {
  return (
    <span className={styles.blocks} aria-hidden="true">
      {Array.from({ length: 10 }, (_, k) => (
        <i key={k} className={k >= sajuParts ? styles.astroBlock : undefined} />
      ))}
    </span>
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
    <section className={styles.evCard} aria-label={ui('evKick', L)}>
      <p className={styles.evKick}>{ui('evKick', L)}</p>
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
      <p className={styles.evFoot}>
        <ShareBlocks sajuParts={ev.share.sajuParts} />
        <span className={styles.share}>{ev.share.text}</span>
      </p>
    </section>
  )
}
