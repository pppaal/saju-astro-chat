/* ============================================================
   처음 온 /calendar — 폼 위의 'Example' 달(성장 계획 #4, 감사 F1).
   ───────────────────────────────────────────────────────────
   낯선 사람이 달력을 한 번도 못 보고 생년월일 폼부터 만났다. 이제 폼 위에 /calendar/preview 의
   예시 인물(sample.ts) 그 달을 작게 그린다 — 실제 엔진 출력(sampleModel.ts), 지어낸 데이터 없음.

   - 상태 없는 표시 컴포넌트(서버에서 그린다). 칸은 누를 수 없고, 'Open this example' 링크가
     예시 달력 전체(/calendar/preview)로 간다.
   - 진짜 달력의 카드 · 격자 · 열쇠 줄을 그대로 쓴다(FortuneCalendar.module.css · KeyLine) — 두 달이
     다르게 보일 수 없다. 표시는 drawnState(엔진 PlainDay.k)뿐. 이 카드만의 것은 samplePeek.module.css.
   - 격자 아래 = 오늘부터 다음 좋은 날 하루: 그날의 그림 · 이름 · 할 일 한 줄(exampleLines) · 이유. 이유는
     사주 한 줄과 서양 점성술 한 줄이고, 할 말이 없는 쪽은 여기서 아예 뺀다(제목이 약속한 'with the reason
     for each' 를 여기서 보인다). 할 일 앞에 'For this person:' — 내 이야기로 읽히지 않게.
     종류(acts.kind)가 없는 옛 달은 그림 없이 예전처럼 할 일과 이유 한 줄(dayAnswer).
   - 예시 달을 못 만들면(model null) 이름표와 링크만 — 폼은 늘 뜬다.
   ============================================================ */

import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainCalendarModel } from '@/lib/calendar-engine/plain/plainTypes'
import { dowHeads, drawnState, say, shortDate, ui } from '@/lib/calendar-engine/plain/plainWords'
import { dayAnswer } from '@/lib/calendar-engine/plain/dayAnswer'
import {
  cx,
  dayTitle,
  iconClass,
  markClass,
  wholeTimes,
} from '@/components/calendar/fortune/calendarView'
import { WhyText, dayWhy } from '@/components/calendar/fortune/DayFace'
import calendar from '@/components/calendar/fortune/FortuneCalendar.module.css'
import { IconSprite, MarkIcon } from '@/components/calendar/fortune/icons'
import { KeyLine } from '@/components/calendar/fortune/KeyLine'
import { MonthTitle } from '@/components/calendar/fortune/MonthTitle'
import { markInk } from '@/components/calendar/fortune/markInk'
import { KindPicture } from '@/components/site/KindPicture'
import { Loading } from '@/components/site/Loading'
import { COLD_CALENDAR_EXAMPLE_HREF, samplePeekCopy, samplePeekGridLabel } from './coldGateCopy'
import { peekDay } from './preview/exampleLines'
import { sampleBornLine } from './preview/sample'
import styles from './samplePeek.module.css'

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
      {who && <span>{wholeTimes(who)}</span>}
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
  const why = peekDay(m, todayIso)
  const answer = why
    ? dayAnswer(why, L, { isToday: why.iso === todayIso, lunarYearAnimal: model.lunarYearAnimal })
    : null
  const reasons = why?.acts?.kind
    ? dayWhy(why.acts, L).shown.filter((x) => x !== ui('skyNone', L))
    : []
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
        <MonthTitle y={m.y} m={m.m} locale={L} />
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
          {why.acts?.kind && (
            <KindPicture
              kind={why.acts.kind}
              young={why.acts.young}
              state={drawnState(why.k)}
              size="large"
              className={styles.pic}
            />
          )}
          <p>{shortDate(why.iso, L)}</p>
          <p className={styles.name}>
            <span className={calendar.verdict}>{dayTitle(why, L)}</span>
            <MarkIcon mark={drawnState(why.k)} className={iconClass(drawnState(why.k))} />
          </p>
          <p>
            <b>{samplePeekCopy(L).forWho}</b> {answer?.line}
            {!why.acts?.kind && answer?.why && ` ${answer.why}`}
          </p>
          {reasons.map((x) => (
            <p key={x} className={styles.reason}>
              <WhyText text={x} />
            </p>
          ))}
        </div>
      ) : null}
      <ExampleLink locale={L} />
    </section>
  )
}
