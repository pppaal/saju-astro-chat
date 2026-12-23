'use client'

/**
 * 하루 읽기 — 휴대폰 바텀 시트와 넓은 화면 고정 패널이 같은 내용을 쓴다(압축 달력 K1r2r3).
 *
 * 닫힌 모습(순서 고정): 날짜 칩 · 이름(drawnTitle) + 표시 · 날 넘김 ‹ ›(시트는 × 도) → 등급 줄
 * (G1 · S1, 공휴일이면 앞에 이름) → 한 줄(lineParts.rest) → 'Why:' 한 문장(because.short) →
 * Good for · Try not to 첫 줄씩 → (내 달력만) 'Share this day' → (패널) 'Next good day' 또는
 * 'Back to today' → 접힘 'More about this day'(owner T3, 처음엔 닫힘 — 열면 calendar.why_open).
 *
 * 접힘 안: Also good for / Also try not to(엔진 목록의 나머지) → 'Every reason'(판정 문장, 사주 ·
 * 서양 점성 근거 줄, 뜻 한 줄) → 'How the mark was set:' 몫 문장 → 'Hours and dates'(수월한 시간 ·
 * 달 · 공휴일 · 절기) → Tip → 내 캘린더에 넣기 · 이날 물어보기 → 약속 아님 → 만세력과 맞춰 보기(접힘) →
 * 달력이 정하는 방식.
 *
 * 보이는 EN 문장은 화면 풀이(gloss — 뜻은 같고 말만 쉽게)를 거친다. KO 는 그대로. 판정 · 표시는 엔진
 * 종류에서만, .ics · 상담사 넘김은 엔진 문장 그대로(여기서 풀지 않는다).
 */
import { useState } from 'react'
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import {
  diffDays,
  dow3,
  gloss,
  longDate,
  say,
  ui,
  zoneLabel,
} from '@/lib/calendar-engine/plain/plainWords'
import { googleCalendarLink } from '@/lib/calendar-engine/plain/ics'
import { Icon, MarkIcon } from './icons'
import { EditBirthLink } from './EditBirthLink'
import { EvidenceCard } from './EvidenceCard'
import { NextGoodButton } from './TodayCard'
import {
  cx,
  drawnState,
  drawnTitle,
  gradeLine,
  iconClass,
  isGood,
  markClass,
  nextGoodIso,
  tense,
  type DayIndex,
} from './calendarView'
import styles from './FortuneCalendar.module.css'

/** 'For checking against an almanac' 줄의 data-dkey — 엔진 키(한자 · 한글이 섞인다)를 ASCII 로. */
export const dkeyAttr = (key: string): string => encodeURIComponent(key)

/** 날짜 칩 — 위 띠(오늘이면 'Today', 아니면 요일) + 날짜 숫자, 그려지는 표시로 칠한다. 읽기는 건너뛴다. */
export function DateChip({
  day,
  isToday,
  locale: L,
}: {
  day: PlainDay
  isToday: boolean
  locale: AppLocale
}) {
  return (
    <span className={cx(styles.chip, markClass(drawnState(day.k)))} aria-hidden="true">
      <span className={styles.cb}>{isToday ? ui('today', L) : dow3(day.iso, L)}</span>
      <span className={styles.cn}>{day.d}</span>
    </span>
  )
}

/**
 * 'Why: In Korean astrology, …' — 한 문장(엔진 because.short, 화면 풀이를 거친 글을 받는다).
 * data-engine-text: 엔진이 낸 문장(화면 풀이만 거친 것) 표시 — e2e 낱말 예산이 날마다 바뀌는 이 글과
 * 화면 말(라벨)을 나눠 센다.
 */
export function WhyLine({
  text,
  locale: L,
  as = 'p',
}: {
  text: string
  locale: AppLocale
  as?: 'p' | 'span'
}) {
  const T = as
  return (
    <T className={styles.why}>
      <b>{ui('whyLine', L)}</b> <span data-engine-text="">{text}</span>
    </T>
  )
}

export interface DayReadProps {
  day: PlainDay
  month: PlainMonth
  locale: AppLocale
  todayIso: string
  /** 하루를 세는 존 도시('Chicago') — 화면은 zoneLabel 로('US Central'). */
  zone: string
  timeUnknown: boolean
  /** 출생시각 미상일 때 도움 되는 오행이 시각과 무관한가 — 아니면 시간 줄이 'Depends on your birth hour'. */
  balanceStable: boolean
  /** 설 기준 띠 — 화면 풀이가 'your zodiac animal (Pig)' 를 쓸지 정한다(plainGloss). */
  lunarYearAnimal?: string
  idx: DayIndex
  where: 'sheet' | 'panel'
  onOpen: (iso: string, trigger?: HTMLElement | null) => void
  onClose?: () => void
  askHref: string
  askCaption: string
  onAsk: () => void
  onAddGoogle: (day: PlainDay) => void
  onAddIcs: (day: PlainDay) => void
  /** 'Add your birth time' — 이 화면의 출생 정보 창을 연다. */
  onAddTime?: () => void
  /** 'More about this day' 접힘이 열림(퍼널 calendar.why_open — 이름만). */
  onWhyOpen?: () => void
  /** 'Share this day'(성장 계획 #5) — 내 달력에서만(예시 달은 넘기지 않는다). */
  onShare?: (day: PlainDay) => void
  /** 링크를 만드는 중인 날(버튼 잠금). */
  sharingIso?: string | null
}

export function DayRead(props: DayReadProps) {
  const { day, month, locale: L, todayIso, idx, where } = props
  const [addOpen, setAddOpen] = useState(false)
  const isToday = day.iso === todayIso
  const t = (s: string) => tense(s, isToday, L)
  const g = (s: string) => gloss(s, L, { lunarYearAnimal: props.lunarYearAnimal })
  const at = idx.isos.indexOf(day.iso)
  const prevIso = idx.isos[at - 1]
  const nextIso = idx.isos[at + 1]
  const hasPrev = !!prevIso && diffDays(prevIso, day.iso) === 1
  const hasNext = !!nextIso && diffDays(day.iso, nextIso) === 1
  const mark = drawnState(day.k)
  const title = drawnTitle(day.k, L)
  const ev = day.ev
  const why = ev ? (ev.because.short ?? ev.because.text) : null
  const evs = month.events.filter((e) => e.d === day.d)
  const zone = zoneLabel(props.zone, L)
  const moreGood = day.good.slice(1)
  const moreNot = day.tryNot.slice(1)
  const w = day.why
  // 패널 꼬리 — 오늘이면 다음 좋은 날(오늘이 좋은 날이 아닐 때), 다른 날이면 오늘로.
  const ng =
    where === 'panel' && isToday && !isGood(day) ? nextGoodIso(idx, todayIso, todayIso) : null
  const hoursLine = day.hours
    ? say.hoursAround(day.hours, zone, L)
    : props.timeUnknown && !props.balanceStable
      ? ui('hoursDepends', L)
      : null

  return (
    <>
      <div className={styles.dhead}>
        <DateChip day={day} isToday={isToday} locale={L} />
        <div className={styles.vline}>
          <h2 className={styles.verdict}>{title}</h2>
          <MarkIcon mark={mark} className={cx(styles.ic, styles.vicon, iconClass(mark))} />
        </div>
        <div className={styles.dctl}>
          <button
            type="button"
            className={styles.iconbtn}
            aria-label={ui('prevDay', L)}
            disabled={!hasPrev}
            onClick={() => hasPrev && props.onOpen(prevIso)}
          >
            <Icon id="left" className={styles.ic} />
          </button>
          <button
            type="button"
            className={styles.iconbtn}
            aria-label={ui('nextDay', L)}
            disabled={!hasNext}
            onClick={() => hasNext && props.onOpen(nextIso)}
          >
            <Icon id="right" className={styles.ic} />
          </button>
          {where === 'sheet' && props.onClose && (
            <button
              type="button"
              className={styles.iconbtn}
              aria-label={ui('close', L)}
              data-close=""
              onClick={props.onClose}
            >
              <Icon id="close" className={styles.ic} />
            </button>
          )}
        </div>
        <p className={styles.grade}>{gradeLine(day, month, L)}</p>
      </div>
      <span className={styles.vh}>
        {longDate(day.iso, L)}
        {isToday ? `, ${ui('today', L).toLowerCase()}` : ''}
      </span>

      <div className={styles.dbody}>
        <p className={styles.say} data-engine-text="">
          {g(t(day.lineParts?.rest ?? day.line))}
        </p>
        {why && <WhyLine text={g(t(why))} locale={L} />}
        {(day.good.length > 0 || day.tryNot.length > 0) && (
          <dl className={styles.dolist}>
            {day.good.length > 0 && (
              <div className={styles.yes}>
                <dt>
                  <i>
                    <Icon id="yes" className={styles.ic} />
                  </i>
                  {ui('goodFor', L)}
                </dt>
                <dd data-engine-text="">{day.good[0].t}</dd>
              </div>
            )}
            {day.tryNot.length > 0 && (
              <div className={styles.no}>
                <dt>
                  <i>
                    <Icon id="no" className={styles.ic} />
                  </i>
                  {ui('tryNot', L)}
                </dt>
                <dd data-engine-text="">{day.tryNot[0]}</dd>
              </div>
            )}
          </dl>
        )}

        {props.onShare && (
          <button
            type="button"
            className={cx(styles.pill, styles.shareBtn)}
            data-share="day"
            disabled={props.sharingIso === day.iso}
            aria-busy={props.sharingIso === day.iso || undefined}
            onClick={() => props.onShare?.(day)}
          >
            <Icon id="share" className={styles.ic} />
            {props.sharingIso === day.iso ? ui('shareMaking', L) : ui('shareDay', L)}
          </button>
        )}

        {where === 'panel' && (ng || !isToday) && (
          <div className={styles.pfoot}>
            {ng ? (
              <NextGoodButton iso={ng} locale={L} onOpen={props.onOpen} />
            ) : (
              <button
                type="button"
                className={styles.ng}
                onClick={(e) => props.onOpen(todayIso, e.currentTarget)}
              >
                <Icon id="left" className={cx(styles.ic, styles.chev)} />
                <b>{ui('backToday', L)}</b>
              </button>
            )}
          </div>
        )}

        <details
          className={styles.more}
          onToggle={(e) => {
            if (e.currentTarget.open) props.onWhyOpen?.()
          }}
        >
          <summary>
            {ui('moreAbout', L)} <Icon id="right" className={styles.ic} />
          </summary>
          <section className={styles.mbody} aria-label={ui('everyReason', L)}>
            {moreGood.length > 0 && (
              <>
                <h4>{ui('alsoGood', L)}</h4>
                <p>{moreGood.map((x) => x.t).join(' · ')}</p>
              </>
            )}
            {moreNot.length > 0 && (
              <>
                <h4>{ui('alsoNot', L)}</h4>
                <p>{moreNot.join(' · ')}</p>
              </>
            )}
            {ev && (
              <>
                <h4>{ui('everyReason', L)}</h4>
                <EvidenceCard ev={ev} locale={L} gloss={(s) => g(t(s))} />
                <p>
                  <b>{ui('markSet', L)}</b> {g(ev.share.text)}
                </p>
              </>
            )}
            {(hoursLine || evs.length > 0) && (
              <>
                <h4>{ui('hoursDates', L)}</h4>
                <div className={styles.facts}>
                  {hoursLine && (
                    <p>
                      <Icon id="clock" className={styles.ic} />
                      <span>
                        {ui('smootherHoursDay', L)}: {hoursLine}
                        {!day.hours && (
                          <>
                            {' · '}
                            <EditBirthLink className={styles.addtime} onOpen={props.onAddTime}>
                              {ui('addIt', L)}
                            </EditBirthLink>
                          </>
                        )}
                        {day.hours && props.timeUnknown && (
                          <small className={styles.small}>{ui('hoursStableNote', L)}</small>
                        )}
                      </span>
                    </p>
                  )}
                  {evs.map((e) => (
                    <p key={`${e.kind}-${e.d}`}>
                      <Icon id="moon" className={styles.ic} />
                      <span>{g(e.text)}</span>
                    </p>
                  ))}
                </div>
              </>
            )}
            {day.tip && (
              <>
                <h4>{ui('tipHead', L)}</h4>
                <p>{g(t(day.tip))}</p>
              </>
            )}
            <div className={styles.dacts}>
              <button
                type="button"
                className={styles.pill}
                aria-expanded={addOpen}
                onClick={() => setAddOpen((v) => !v)}
              >
                <Icon id="cal" className={styles.ic} />
                {ui('addDay', L)}
              </button>
              <a className={styles.pill} href={props.askHref} onClick={props.onAsk}>
                <Icon id="chat" className={styles.ic} />
                {ui('askAbout', L)}
              </a>
            </div>
            {addOpen && (
              <div className={styles.addmenu}>
                <div className={styles.two}>
                  <a
                    className={styles.pill}
                    href={googleCalendarLink({ iso: day.iso, ...day.note }, L)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => props.onAddGoogle(day)}
                  >
                    {ui('googleCal', L)}
                  </a>
                  <button type="button" className={styles.pill} onClick={() => props.onAddIcs(day)}>
                    {ui('appleOutlook', L)}
                  </button>
                </div>
                <p className={styles.small}>{ui('addNote', L)}</p>
              </div>
            )}
            <p className={styles.askcap}>{props.askCaption}</p>
            <p className={styles.fine}>{ui('promise', L)}</p>
            {w.details.length > 0 && (
              <details className={styles.readers}>
                <summary>
                  {ui('chartDetails', L)} <Icon id="right" className={styles.ic} />
                </summary>
                <dl>
                  {w.details.map((r, i) => (
                    <div key={`${r.key ?? r.label}-${i}`} style={{ display: 'contents' }}>
                      <dt data-dkey={r.key ? dkeyAttr(r.key) : undefined}>{g(r.label)}</dt>
                      <dd>
                        {r.head && (
                          <>
                            <b>{g(r.head)}</b> ·{' '}
                          </>
                        )}
                        {g(r.text)}
                        {r.link === 'addTime' && (
                          <>
                            {' '}
                            <EditBirthLink className={styles.addtime} onOpen={props.onAddTime}>
                              {ui('addBirthTime', L)}
                            </EditBirthLink>
                          </>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
            <p className={styles.small}>
              <a className={styles.foldLink} href="/calendar/how">
                {ui('howDecides', L)}
              </a>
            </p>
          </section>
        </details>
      </div>
    </>
  )
}
