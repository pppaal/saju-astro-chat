/* ============================================================
   처음 온 /calendar — 폼 위의 'Example' 달(성장 계획 #4, 감사 F1).
   ───────────────────────────────────────────────────────────
   낯선 사람이 달력을 한 번도 못 보고 생년월일 폼부터 만났다. 이제 폼 위에 /calendar/preview 의
   예시 인물(sample.ts) 그 달을 작게 그린다 — 실제 엔진 출력(sampleModel.ts), 지어낸 데이터 없음.

   - 상태 없는 표시 컴포넌트(서버에서 그린다). 칸은 누를 수 없고, 'See an example first' 링크가
     예시 달력 전체(/calendar/preview)로 간다.
   - 진짜 달력의 카드 · 격자 · 열쇠 줄을 그대로 쓴다(FortuneCalendar.module.css · KeyLine) — 두 달이
     다르게 보일 수 없다. 표시는 drawnState(엔진 PlainDay.k)뿐. 이 카드만의 것은 samplePeek.module.css.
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
  dowHeads,
  drawnState,
  drawnTitle,
  say,
  shortDate,
} from '@/lib/calendar-engine/plain/plainWords'
import { gloss } from '@/lib/calendar-engine/plain/plainGloss'
import { undateText } from '@/lib/calendar-engine/derivers/datedText'
import { cx, iconClass, isGood, markClass } from '@/components/calendar/fortune/calendarView'
import calendar from '@/components/calendar/fortune/FortuneCalendar.module.css'
import { IconSprite, MarkIcon } from '@/components/calendar/fortune/icons'
import { KeyLine } from '@/components/calendar/fortune/KeyLine'
import { markInk } from '@/components/calendar/fortune/markInk'
import { Loading } from '@/components/site/Loading'
import { COLD_CALENDAR_EXAMPLE_HREF, samplePeekCopy, samplePeekGridLabel } from './coldGateCopy'
import { sampleBornLine } from './preview/sample'
import styles from './samplePeek.module.css'

/**
 * 이유를 보여 줄 하루 — 오늘(포함)부터 그 달의 다음 좋은 날, 없으면 그 달 최고의 날, 그것도 없으면
 * null. 순수 함수(오늘은 모델의 todayIso).
 */
export function peekReasonDay(month: PlainMonth, todayIso: string): PlainDay | null {
  const next = month.days.find((d) => d.iso >= todayIso && isGood(d))
  if (next) return next
  if (month.best) return month.days.find((d) => d.d === month.best) ?? null
  return null
}

function ExampleLink({ locale }: { locale: AppLocale }) {
  return (
    <a className={styles.link} href={COLD_CALENDAR_EXAMPLE_HREF} data-testid="see-example">
      {samplePeekCopy(locale).seeExample}
    </a>
  )
}

/** 'Example' — 그리고 누구의 달인지(만든 인물). */
function Top({ locale, who }: { locale: AppLocale; who?: string }) {
  return (
    <p className={styles.top}>
      <b>{samplePeekCopy(locale).badge}</b>
      {who && <span>{who}</span>}
    </p>
  )
}

const CARD = cx(calendar.card, styles.peek)

/** 예시 달을 받는 동안(Suspense) — 같은 크기의 빈 카드(자리 밀림 없게). */
export function SamplePeekSkeleton({ locale }: { locale: AppLocale }) {
  return (
    <section className={CARD} aria-busy="true" data-testid="sample-peek">
      <Top locale={locale} />
      <div className={styles.waiting}>
        <Loading locale={locale} />
      </div>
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
      <section className={CARD} data-testid="sample-peek">
        <Top locale={locale} who={sampleBornLine(locale)} />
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
      className={CARD}
      style={markInk}
      aria-labelledby="sample-peek-title"
      data-testid="sample-peek"
      data-sample-ym={m.ym}
    >
      <IconSprite lines={[]} />
      <Top locale={L} who={sampleBornLine(L)} />
      <h2 id="sample-peek-title" className={calendar.mtitle}>
        {m.name} <span className={calendar.yr}>{m.y}</span>
        <span className={styles.zone}> · {say.zoneTime(model.zone, L)}</span>
      </h2>
      <div className={calendar.grid} aria-hidden="true">
        {dowHeads(L).map((d) => (
          <span key={d} className={calendar.wd}>
            {d.slice(0, L === 'ko' ? 1 : 2)}
          </span>
        ))}
      </div>
      <div className={cx(calendar.grid, styles.days)} role="img" aria-label={gridLabel}>
        {blanks.map((i) => (
          <span key={`b${i}`} />
        ))}
        {m.days.map((d) => {
          const mark = drawnState(d.k)
          return (
            <span
              key={d.iso}
              className={cx(
                calendar.cell,
                markClass(mark),
                d.iso === todayIso && calendar.isToday,
                d.iso < todayIso && calendar.isPast,
                d.iso === why?.iso && calendar.isSel
              )}
              data-kind={d.k}
              data-mark={mark}
            >
              <span className={calendar.num}>{d.d}</span>
              <MarkIcon mark={mark} className={cx(calendar.ci, iconClass(mark))} />
            </span>
          )
        })}
      </div>
      <KeyLine locale={L} />
      {why ? (
        <div className={styles.why}>
          <p>
            <MarkIcon mark={drawnState(why.k)} className={iconClass(drawnState(why.k))} />
            <b>{shortDate(why.iso, L)}</b> · {drawnTitle(why.k, L)}
          </p>
          <p>
            <b>{samplePeekCopy(L).forWho}</b>{' '}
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
