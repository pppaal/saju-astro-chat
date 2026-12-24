'use client'

/**
 * 'Reasons in detail' — 하루 읽기 접힘('More about this day') 안의 근거(압축 달력 K1r2r3).
 *
 * 판정 한 문장(verdictWords) → 'Korean astrology (saju)' 근거 줄(창이 부른 이유 먼저) → 'Western astrology'
 * 근거 줄(점수에 든 가장 높은 항목, 없으면 왜 없는지 한 줄) → 'Why:' 가 고른 줄의 뜻 한 줄. 줄마다
 * 올림 · 내림 띠('lifts a lot' · 'slows somewhat'). 숫자 · 막대 없음.
 *
 * 글은 엔진 문장 그대로 — 보이는 EN 은 부르는 쪽이 넘긴 화면 풀이(gloss)를 거친다(뜻은 같고 말만
 * 쉽게, KO 는 그대로). 두 체계가 '맞는다'고 하지 않는다 — 각자의 줄만 보인다.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainEvidence, PlainReason } from '@/lib/calendar-engine/plain/plainTypes'
import { tagGlossEn, tagWords, ui, verdictWords } from '@/lib/calendar-engine/plain/plainWords'
import styles from './FortuneCalendar.module.css'

const TAG_CLASS = { lift: styles.tLift, pull: styles.tPull, mix: undefined } as const
export const tagClass = (r: Pick<PlainReason, 'tag'>) => TAG_CLASS[r.tag.dir]

/** 줄 띠 — EN 은 쉬운 말('lifts a lot'), KO 는 엔진 띠 말 그대로. */
export function reasonTag(r: Pick<PlainReason, 'tag'>, L: AppLocale): string {
  return L === 'en' ? tagGlossEn(r.tag) : tagWords(r.tag, L)
}

function ReasonRow({
  r,
  locale: L,
  gloss,
}: {
  r: PlainReason
  locale: AppLocale
  gloss: (s: string) => string
}) {
  return (
    <li className={tagClass(r)}>
      <span>
        {gloss(r.long)}
        {r.when ? ` · ${r.when}` : ''}
      </span>
      <em>{reasonTag(r, L)}</em>
    </li>
  )
}

/** 'Why:' 가 고른 줄의 뜻 — 사주 줄을 골랐으면 그 줄, 아니면 점성 줄. */
export function meaningOf(ev: PlainEvidence): string | null {
  const bi = ev.because.saju
  if (bi >= 0) return ev.saju[bi]?.mean ?? null
  return ev.astro?.mean ?? null
}

export function EvidenceCard({
  ev,
  saju,
  locale: L,
  gloss,
}: {
  ev: PlainEvidence
  /** The Korean-astrology rows to show (dayAnswer.foldReasons). */
  saju: readonly PlainReason[]
  locale: AppLocale
  /** 보이는 글의 화면 풀이(EN) — 부르는 쪽이 띠 기준(lunarYearAnimal) · 시제를 넣어 넘긴다. */
  gloss: (s: string) => string
}) {
  const v = verdictWords(ev, L)
  const mean = meaningOf(ev)
  return (
    <div data-evidence="">
      <p className={styles.sumUp}>{gloss(v.sub ? `${v.text} ${v.sub}` : v.text)}</p>
      {saju.length > 0 && (
        <>
          <h5>{ui('groupSaju', L)}</h5>
          <ul className={styles.reasons}>
            {saju.map((r) => (
              <ReasonRow key={r.key} r={r} locale={L} gloss={gloss} />
            ))}
          </ul>
        </>
      )}
      <h5>{ui('groupAstro', L)}</h5>
      {ev.astro ? (
        <>
          <ul className={styles.reasons}>
            <ReasonRow r={ev.astro} locale={L} gloss={gloss} />
          </ul>
          {ev.astroMore && <p className={styles.small}>{gloss(ev.astroMore)}</p>}
        </>
      ) : (
        <ul className={styles.reasons}>
          <li>
            <span>
              {ui('evNoAstro', L)}.{' '}
              {ui(ev.astroNone === 'none' ? 'evNoAstroNone' : 'evNoAstroSmall', L)}
            </span>
            <em>{ui('evNotInMark', L)}</em>
          </li>
        </ul>
      )}
      {mean && <p className={styles.mean}>{gloss(mean)}</p>}
    </div>
  )
}
