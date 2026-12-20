/* ============================================================
   처음 온 /calendar — 폼 위의 'Example' 달(성장 계획 #4, 감사 F1).
   ───────────────────────────────────────────────────────────
   낯선 사람이 달력을 한 번도 못 보고 생년월일 폼부터 만났다. 이제 폼 위에 /calendar/preview 의
   예시 인물(sample.ts) 그 달을 작게 그린다 — 실제 엔진 출력(sampleModel.ts), 지어낸 데이터 없음.

   - 상태 없는 표시 컴포넌트(서버에서 그린다). 칸은 누를 수 없고, 'See an example first' 링크가
     예시 달력 전체(/calendar/preview)로 간다.
   - 압축 달력(K1r2r3)과 같은 그림(build plan r2 §5.2): 표시는 drawnState(엔진 PlainDay.k)뿐 —
     해(좋음) · 별(최고, 따로 된 칠) · 구름(쉬어 가기), 중간인 날은 빈칸. 지난 날은 칠 없이 흐린 회색
     (표시는 남긴다). 공휴일 글자 없음. 같은 4 항목 열쇠 줄.
   - 이유 한 줄 = 오늘부터 다음 좋은 날의 'Why:' 짧은 문장(because.short, 없으면 그날 한 줄)을 화면
     풀이(gloss, EN 만)에 넣어. 앞에 'For this person:' — 엔진 문장은 2인칭이라 내 이야기로 읽히지 않게.
   - 예시 달을 못 만들면(model null) 이름표와 링크만 — 폼은 늘 뜬다.
   ============================================================ */

import type { AppLocale } from '@/i18n/localeSwitch'
import type {
  PlainCalendarModel,
  PlainDay,
  PlainMonth,
} from '@/lib/calendar-engine/plain/plainTypes'
import {
  KIND_WORDS,
  dowHeads,
  drawnState,
  drawnTitle,
  say,
  shortDate,
  ui,
  type DrawnMark,
} from '@/lib/calendar-engine/plain/plainWords'
import { gloss } from '@/lib/calendar-engine/plain/plainGloss'
import { undateText } from '@/lib/calendar-engine/derivers/datedText'
import { Icon, IconSprite, MarkIcon } from '@/components/calendar/fortune/icons'
import { COLD_CALENDAR_EXAMPLE_HREF, samplePeekCopy, samplePeekGridLabel } from './coldGateCopy'
import { sampleBornLine } from './preview/sample'
import styles from './samplePeek.module.css'

const isGoodKind = (d: PlainDay) => d.k === 'good' || d.k === 'best'

const MARK_CLASS: Record<DrawnMark, string | undefined> = {
  good: styles.mGood,
  best: styles.mBest,
  easy: styles.mEasy,
  none: undefined,
}
const ICON_CLASS: Record<DrawnMark, string | undefined> = {
  good: styles.icGood,
  best: styles.icBest,
  easy: styles.icEasy,
  none: undefined,
}
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** 열쇠 줄 — 달력과 같은 4 항목(Good · Best · Take it easy · No mark: in-between), 한 줄. */
function PeekKey({ locale: L }: { locale: AppLocale }) {
  return (
    <div className={styles.key} role="list" aria-label={ui('keyAria', L)}>
      {(['good', 'best', 'easy'] as const).map((mark) => (
        <span key={mark} className={styles.ki} role="listitem" data-mark={mark}>
          <i className={cx(styles.sw, MARK_CLASS[mark])}>
            <Icon id={mark} className={cx(styles.ic, ICON_CLASS[mark])} />
          </i>
          {KIND_WORDS[mark].word[L]}
        </span>
      ))}
      <span className={styles.ki} role="listitem" data-mark="none">
        {ui('keyNone', L)}
      </span>
    </div>
  )
}

/**
 * 이유를 보여 줄 하루 — 오늘(포함)부터 그 달의 다음 좋은 날, 없으면 그 달 최고의 날, 그것도 없으면
 * null. 순수 함수(오늘은 모델의 todayIso).
 */
export function peekReasonDay(month: PlainMonth, todayIso: string): PlainDay | null {
  const next = month.days.find((d) => d.iso >= todayIso && isGoodKind(d))
  if (next) return next
  if (month.best) return month.days.find((d) => d.d === month.best) ?? null
  return null
}

function ExampleLink({ locale }: { locale: AppLocale }) {
  return (
    <a className={styles.link} href={COLD_CALENDAR_EXAMPLE_HREF} data-testid="see-example">
      {samplePeekCopy(locale).seeExample}
      <span aria-hidden="true"> →</span>
    </a>
  )
}

function Badge({ locale }: { locale: AppLocale }) {
  return <span className={styles.badge}>{samplePeekCopy(locale).badge}</span>
}

/** 예시 달을 받는 동안(Suspense) — 같은 크기의 빈 카드(자리 밀림 없게). */
export function SamplePeekSkeleton({ locale }: { locale: AppLocale }) {
  return (
    <section className={styles.peek} aria-busy="true" data-testid="sample-peek">
      <div className={styles.top}>
        <Badge locale={locale} />
      </div>
      <div className={styles.skeleton} aria-hidden="true" />
      <ExampleLink locale={locale} />
    </section>
  )
}

export default function SamplePeek({
  model,
  locale,
}: {
  model: PlainCalendarModel | null
  locale: AppLocale
}) {
  const m = model?.months[0]
  if (!model || !m) {
    return (
      <section className={styles.peek} data-testid="sample-peek">
        <div className={styles.top}>
          <Badge locale={locale} />
          <span className={styles.who}>{sampleBornLine(locale)}</span>
        </div>
        <ExampleLink locale={locale} />
      </section>
    )
  }
  const L = model.locale
  const todayIso = model.todayIso
  const blanks = Array.from({ length: m.firstDow }, (_, i) => i)
  const why = peekReasonDay(m, todayIso)
  const whyIsToday = why?.iso === todayIso
  const whyText = why ? (why.ev?.because.short ?? why.line) : ''
  const gridLabel = samplePeekGridLabel(m.name, m.y, m.counts.good, m.counts.easy, L)

  return (
    <section
      className={styles.peek}
      aria-labelledby="sample-peek-title"
      data-testid="sample-peek"
      data-sample-ym={m.ym}
    >
      <IconSprite />
      <div className={styles.top}>
        <Badge locale={L} />
        <span className={styles.who}>{sampleBornLine(L)}</span>
      </div>
      <h2 id="sample-peek-title" className={styles.month}>
        {m.name} <span className={styles.yr}>{m.y}</span>
        <span className={styles.zone}> · {say.zoneTime(model.zone, L)}</span>
      </h2>
      <div className={styles.dow} aria-hidden="true">
        {dowHeads(L).map((d) => (
          <span key={d}>{d.slice(0, L === 'ko' ? 1 : 2)}</span>
        ))}
      </div>
      <div className={styles.grid} role="img" aria-label={gridLabel}>
        {blanks.map((i) => (
          <span key={`b${i}`} className={styles.blank} />
        ))}
        {m.days.map((d) => {
          const mark = drawnState(d.k)
          return (
            <span
              key={d.iso}
              className={cx(
                styles.cell,
                MARK_CLASS[mark],
                d.iso === todayIso && styles.today,
                d.iso < todayIso && styles.past,
                why && d.iso === why.iso && styles.picked
              )}
              data-kind={d.k}
              data-mark={mark}
            >
              <span className={styles.num}>{d.d}</span>
              <MarkIcon mark={mark} className={cx(styles.ic, ICON_CLASS[mark])} />
            </span>
          )
        })}
      </div>
      <PeekKey locale={L} />
      {why ? (
        <div className={styles.why}>
          <p className={styles.whyHead}>
            <MarkIcon
              mark={drawnState(why.k)}
              className={cx(styles.ic, ICON_CLASS[drawnState(why.k)])}
            />
            <b>{shortDate(why.iso, L)}</b> · {drawnTitle(why.k, L)}
          </p>
          <p className={styles.whyText}>
            <span className={styles.forWho}>{samplePeekCopy(L).forWho}</span>{' '}
            {gloss(whyIsToday ? whyText : undateText(whyText, L === 'ko'), L, {
              lunarYearAnimal: model.lunarYearAnimal,
            })}
          </p>
        </div>
      ) : null}
      <ExampleLink locale={L} />
    </section>
  )
}
