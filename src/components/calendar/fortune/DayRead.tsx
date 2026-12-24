'use client'

/**
 * 하루 읽기 — 휴대폰 바텀 시트와 넓은 화면 고정 패널이 같은 내용을 쓴다(압축 달력 K1r2r3).
 *
 * 닫힌 모습(순서 고정): 날짜 칩 · 이름(drawnTitle) + 표시 · 날 넘김 ‹ ›(시트는 × 도) → 회색 줄
 * (dayNote: 이달에서의 자리 또는 그날의 이름 · 편한 시간) → 'Why:' 왜 이 표시인가(acts.mark — 표시 있는
 * 날은 늘, 표시 없는 날은 맞는 오행의 날에만) → 할 일(체크) · 조심할 일(느낌표), 표시 쪽이 먼저, 저마다
 * 이유('Why:' 가 이미 말한 이유는 다시 쓰지 않는다) →
 * (내 달력만) 'Share this day' → (패널) 'Next good day' 또는 'Back to today' → 접힘 'More about this
 * day'(owner T3, 처음엔 닫힘 — 열면 calendar.why_open).
 * acts 가 없는 날(옛 캐시 행 · 확실한 이유가 없는 날): 한 줄 → 'Why:' → Good for · Try not to 첫 줄씩.
 *
 * 접힘 안: Your four signs(내 네 자리와 그날의 이름, acts 가 있는 날만) → Good for / Try not to 나머지와
 * Tip(acts 가 없는 날만) → 'Reasons in detail'(판정 문장, 사주 ·
 * 서양 점성 근거 줄, 뜻 한 줄) → 'How the mark was set:' 몫 문장 → 'Hours and dates'(수월한 시간 ·
 * 달 · 공휴일 · 절기) → 내 캘린더에 넣기 · 이날 물어보기 → 약속 아님 → 만세력과 맞춰 보기(접힘) →
 * 달력이 정하는 방식.
 *
 * 보이는 EN 문장은 화면 풀이(gloss — 뜻은 같고 말만 쉽게)를 거친다. KO 는 그대로. 판정 · 표시는 엔진
 * 종류에서만, .ics · 상담사 넘김은 엔진 문장 그대로(여기서 풀지 않는다).
 */
import { useState } from 'react'
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { actRows, dayAnswer, foldReasons } from '@/lib/calendar-engine/plain/dayAnswer'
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
import { Button, IconButton, buttonLook } from '@/components/site/Button'
import { CloseMark } from '@/components/site/icons'
import { Icon, MarkIcon } from './icons'
import { EditBirthLink } from './EditBirthLink'
import { EvidenceCard } from './EvidenceCard'
import { Fold } from './Fold'
import { Press } from './Press'
import { NextGoodButton } from './TodayCard'
import { signLine } from './YourSigns'
import {
  cx,
  dayNote,
  drawnState,
  drawnTitle,
  iconClass,
  isGood,
  markClass,
  nextGoodIso,
  tense,
  type DayIndex,
} from './calendarView'
import styles from './FortuneCalendar.module.css'

/** A plain link in the look of a button: it leaves the calendar for the counselor or Google. */
const LINK_BUTTON = buttonLook({ kind: 'second', compact: true })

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
 * 'Christmas Eve · easiest 3–11 pm' — 회색 줄(calendarView.dayNote). 조각은 저마다 한 덩어리로 다음 줄로
 * 넘어가고, 줄 첫머리에는 점이 서지 않는다(CSS). 조각이 없으면 그리지 않는다.
 */
export function DayNote({ parts, className }: { parts: string[]; className: string }) {
  if (parts.length === 0) return null
  return (
    <span className={cx(styles.note, className)}>
      <span className={styles.parts} data-engine-text="">
        {parts.map((p, i) => (
          <span key={p} className={styles.part}>
            {i > 0 && <span className={styles.dot}> · </span>}
            {p}
          </span>
        ))}
      </span>
    </span>
  )
}

/**
 * 'Why: It’s a Rooster day. …' — 한 문장(dayAnswer · acts.mark 의 글 그대로).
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
  /** 예시 달: 달력 아래에 네 자리 설명이 없으므로 접힘이 한 문장으로 설명한다. */
  sample?: boolean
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
  const rows = actRows(day)
  const acts = day.acts && rows.length > 0 ? day.acts : null
  const old = acts ? null : dayAnswer(day, L, { isToday, lunarYearAnimal: props.lunarYearAnimal })
  const evs = month.events.filter((e) => e.d === day.d)
  const zone = zoneLabel(props.zone, L)
  // 위에 할 일 · 그만둘 일이 있으면 옛 목록과 팁은 그리지 않는다: 다른 표에서 와서 위 두 줄과 어긋날 수 있다.
  const moreGood = acts ? [] : day.good.slice(1)
  const moreNot = acts ? [] : day.tryNot.slice(1)
  const tip = acts ? null : day.tip
  // 같은 줄이 두 번 오면(같은 이름의 신호 둘) 한 번만 그린다.
  const almanac = day.why.details.filter(
    (r, i, all) =>
      all.findIndex((o) => o.label === r.label && o.head === r.head && o.text === r.text) === i
  )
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
          <IconButton
            label={ui('prevDay', L)}
            disabled={!hasPrev}
            onClick={() => hasPrev && props.onOpen(prevIso)}
          >
            <Icon id="left" className={styles.arrow} />
          </IconButton>
          <IconButton
            label={ui('nextDay', L)}
            disabled={!hasNext}
            onClick={() => hasNext && props.onOpen(nextIso)}
          >
            <Icon id="right" className={styles.arrow} />
          </IconButton>
          {where === 'sheet' && props.onClose && (
            <IconButton label={ui('close', L)} data-close="" onClick={props.onClose}>
              <CloseMark />
            </IconButton>
          )}
        </div>
        <DayNote
          parts={dayNote(day, month, L, { window: true, todayIso })}
          className={styles.grade}
        />
      </div>
      <span className={styles.vh}>
        {longDate(day.iso, L)}
        {isToday ? `, ${ui('today', L).toLowerCase()}` : ''}
      </span>

      <div className={styles.dbody}>
        {acts ? (
          <>
            {acts.mark && <WhyLine text={acts.mark} locale={L} />}
            <ul className={styles.acts}>
              {rows.map((r) => (
                <li key={r.side}>
                  <Icon id={r.side === 'do' ? 'yes' : 'care'} className={styles.ic} />
                  <p>
                    <span className={styles.vh}>
                      {ui(r.side === 'do' ? 'rowDo' : 'rowLeave', L)}:{' '}
                    </span>
                    <b data-engine-text="">{r.text}</b>
                    {/* 위 'Why:' 가 그날을 이미 불렀으면 짧은 이유, 이유까지 말했으면 줄만(같은 말 두 번 없음). */}
                    {r.because && (
                      <span className={styles.because} data-engine-text="">
                        {r.because}
                      </span>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <p className={styles.say} data-engine-text="">
              {old?.line}
            </p>
            {old?.why && <WhyLine text={old.why} locale={L} />}
            {(day.good.length > 0 || day.tryNot.length > 0) && (
              <dl className={styles.dolist}>
                {day.good.length > 0 && (
                  <div>
                    <dt>
                      <Icon id="yes" className={styles.ic} />
                      {ui('goodFor', L)}
                    </dt>
                    <dd data-engine-text="">{day.good[0].t}</dd>
                  </div>
                )}
                {day.tryNot.length > 0 && (
                  <div>
                    <dt>
                      <Icon id="care" className={styles.ic} />
                      {ui('tryNot', L)}
                    </dt>
                    <dd data-engine-text="">{day.tryNot[0]}</dd>
                  </div>
                )}
              </dl>
            )}
          </>
        )}

        {props.onShare && (
          <div className={styles.shareBtn}>
            <Button
              kind="second"
              compact
              data-share="day"
              busy={props.sharingIso === day.iso}
              onClick={() => props.onShare?.(day)}
            >
              <Icon id="share" className={styles.mark} />
              {props.sharingIso === day.iso ? ui('shareMaking', L) : ui('shareDay', L)}
            </Button>
          </div>
        )}

        {where === 'panel' && (ng || !isToday) && (
          <div className={styles.pfoot}>
            {ng ? (
              <NextGoodButton iso={ng} locale={L} onOpen={props.onOpen} />
            ) : (
              <Press className={styles.ng} onClick={(e) => props.onOpen(todayIso, e.currentTarget)}>
                <Icon id="left" className={styles.arrow} />
                <b>{ui('backToday', L)}</b>
              </Press>
            )}
          </div>
        )}

        <Fold
          title={ui('moreAbout', L)}
          className={styles.more}
          onToggle={(e) => {
            if (e.currentTarget.open) props.onWhyOpen?.()
          }}
        >
          <section className={styles.mbody} aria-label={ui('everyReason', L)}>
            {acts && month.key && month.key.signs.length > 0 && (
              <>
                <h4>{say.signsTitle(month.key.signs.length, L)}</h4>
                {props.sample && <p>{ui('signsWhat', L)}</p>}
                <p>{signLine(month.key)}</p>
                <p>{say.dayIs(day.iso, acts.name, L)}</p>
              </>
            )}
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
                <EvidenceCard ev={ev} saju={foldReasons(day)} locale={L} gloss={(s) => g(t(s))} />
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
            {tip && (
              <>
                <h4>{ui('tipHead', L)}</h4>
                <p>{g(t(tip))}</p>
              </>
            )}
            <div className={styles.dacts}>
              <Button
                kind="second"
                compact
                aria-expanded={addOpen}
                onClick={() => setAddOpen((v) => !v)}
              >
                <Icon id="cal" className={styles.mark} />
                {ui('addDay', L)}
              </Button>
              <a className={LINK_BUTTON} href={props.askHref} onClick={props.onAsk}>
                <Icon id="chat" className={styles.mark} />
                {ui('askAbout', L)}
              </a>
            </div>
            {addOpen && (
              <div className={styles.addmenu}>
                <div className={styles.two}>
                  <a
                    className={LINK_BUTTON}
                    href={googleCalendarLink({ iso: day.iso, ...day.note }, L)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => props.onAddGoogle(day)}
                  >
                    {ui('googleCal', L)}
                  </a>
                  <Button kind="second" compact onClick={() => props.onAddIcs(day)}>
                    {ui('appleOutlook', L)}
                  </Button>
                </div>
                <p className={styles.small}>{ui('addNote', L)}</p>
              </div>
            )}
            <p className={styles.askcap}>{props.askCaption}</p>
            <p className={styles.fine}>{ui('promise', L)}</p>
            {almanac.length > 0 && (
              <Fold title={ui('chartDetails', L)} className={styles.readers}>
                <dl>
                  {almanac.map((r, i) => (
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
              </Fold>
            )}
            <p className={styles.small}>
              <a href="/calendar/how">{ui('howDecides', L)}</a>
            </p>
          </section>
        </Fold>
      </div>
    </>
  )
}
