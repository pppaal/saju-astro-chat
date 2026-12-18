/* ============================================================
   처음 온 /calendar — 폼 위의 'Example' 달(성장 계획 #4, 감사 F1).
   ───────────────────────────────────────────────────────────
   낯선 사람이 달력을 한 번도 못 보고 생년월일 폼부터 만났다. 이제 폼 위에 /calendar/preview 의
   예시 인물(sample.ts) 그 달을 작게 그린다 — 실제 엔진 출력(sampleModel.ts), 지어낸 데이터 없음.

   - 상태 없는 표시 컴포넌트(서버에서 그린다). 칸은 누를 수 없고, 'See an example first' 링크가
     예시 달력 전체(/calendar/preview)로 간다.
   - 아이콘은 쉬운 달력과 같은 심볼(IconSprite) · 같은 색 토큰(--sun · --cloud · --plain · --cutout).
   - 이유 한 줄 = 오늘부터 다음 좋은 날의 엔진 문장(PlainDay.line). 없으면 그 달 최고의 날. 앞에
     'For this person:' — 엔진 문장은 2인칭('Your saju…')이라 내 이야기로 읽히지 않게.
   - 예시 달을 못 만들면(model null) 이름표와 링크만 — 폼은 늘 뜬다.
   ============================================================ */

import type { AppLocale } from '@/i18n/localeSwitch'
import type {
  PlainCalendarModel,
  PlainDay,
  PlainMonth,
} from '@/lib/calendar-engine/plain/plainTypes'
import { KIND_WORDS, dowHeads, say, shortDate, ui } from '@/lib/calendar-engine/plain/plainWords'
import { undateText } from '@/lib/calendar-engine/derivers/datedText'
import { Icon, IconSprite } from '@/components/calendar/fortune/icons'
import { COLD_CALENDAR_EXAMPLE_HREF, samplePeekCopy, samplePeekGridLabel } from './coldGateCopy'
import { sampleBornLine } from './preview/sample'
import styles from './samplePeek.module.css'

const isGoodKind = (d: PlainDay) => d.k === 'good' || d.k === 'best'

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
        {m.days.map((d) => (
          <span
            key={d.iso}
            className={[
              styles.cell,
              d.iso === todayIso ? styles.today : '',
              d.iso < todayIso ? styles.past : '',
              why && d.iso === why.iso ? styles.picked : '',
            ]
              .filter(Boolean)
              .join(' ')}
            data-kind={d.k}
          >
            <span className={styles.num}>{d.d}</span>
            <Icon id={d.k} className={styles.ic} />
          </span>
        ))}
      </div>
      <p className={styles.key}>
        <span>
          <Icon id="good" className={styles.ic} />
          {ui('keyGood', L)}
        </span>
        <span>
          <Icon id="easy" className={styles.ic} />
          {ui('keyEasy', L)}
        </span>
      </p>
      {why ? (
        <div className={styles.why}>
          <p className={styles.whyHead}>
            <Icon id={why.k} className={styles.ic} />
            <b>{shortDate(why.iso, L)}</b> · {KIND_WORDS[why.k].title[L]}
          </p>
          <p className={styles.whyText}>
            <span className={styles.forWho}>{samplePeekCopy(L).forWho}</span>{' '}
            {whyIsToday ? why.line : undateText(why.line, L === 'ko')}
          </p>
        </div>
      ) : null}
      <ExampleLink locale={L} />
    </section>
  )
}
