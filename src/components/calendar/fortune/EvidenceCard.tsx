'use client'

/**
 * 'Reasons in detail' — 하루 읽기 접힘('More about this day') 안의 근거(압축 달력 K1r2r3).
 *
 * 판정 한 문장(verdictWords) → 'Korean astrology (saju)' 근거 줄(창이 부른 이유 먼저) → 'Western astrology'
 * 한 줄(내 차트와의 가장 큰 접촉, 없으면 묶음째 없음). 줄마다 올림 · 내림 띠('lifts a lot' · 'slows
 * somewhat') — 둘이 섞인 줄은 띠 없이. 숫자 · 막대 없음.
 *
 * 글은 엔진 문장 그대로 — 보이는 EN 은 부르는 쪽이 넘긴 화면 풀이(gloss)를 거친다(뜻은 같고 말만
 * 쉽게, KO 는 그대로). 두 체계가 '맞는다'고 하지 않는다 — 각자의 줄만 보인다.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainEvidence, PlainReason } from '@/lib/calendar-engine/plain/plainTypes'
import { westReason } from '@/lib/calendar-engine/plain/dayAnswer'
import { tagGlossEn, tagWords, ui, verdictWords } from '@/lib/calendar-engine/plain/plainWords'
import styles from './FortuneCalendar.module.css'

const TAG_CLASS = { lift: styles.tLift, pull: styles.tPull, mix: undefined } as const

/** 줄 띠 — EN 은 쉬운 말('lifts a lot'), KO 는 엔진 띠 말 그대로. */
function reasonTag(r: PlainReason, L: AppLocale): string {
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
    <li className={TAG_CLASS[r.tag.dir]}>
      <span>
        {gloss(r.long)}
        {r.when ? ` · ${r.when}` : ''}
      </span>
      {/* 'Lift and pull' at once tells nobody anything. */}
      {r.tag.dir !== 'mix' && <em>{reasonTag(r, L)}</em>}
    </li>
  )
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
  const west = westReason(ev)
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
      {west && (
        <>
          <h5>{ui('groupAstro', L)}</h5>
          {west === 'everyone' ? (
            <p>{ui('evEveryone', L)}</p>
          ) : (
            <ul className={styles.reasons}>
              <ReasonRow r={west} locale={L} gloss={gloss} />
            </ul>
          )}
        </>
      )}
    </div>
  )
}
