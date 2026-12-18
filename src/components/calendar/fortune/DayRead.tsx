'use client'

/**
 * 하루 읽기 — 모바일 바텀 시트와 데스크톱 고정 패널이 같은 내용을 쓴다.
 * 순서: 날짜 머리 + 기준 줄 → 등급 · 한 줄(day cross v2) → 'Why:' 한 문장 → 'What set today'
 * 10점 막대 → 접힘 'See every reason'(근거 카드, 처음엔 닫힘) → Good for / Try not to → Tip →
 * 시간 · 달력 메모 · 다음 좋은 날 → 그다음 날들 → 내 캘린더에 넣기 · 이날 물어보기 → 'Why this day?'.
 * (근거 카드가 접힌 뒤로 Good for 목록이 바로 아래라, 그 첫 줄만 따로 보이던 'Good for:' 한 줄은 뺐다
 * — 같은 말이 두 번 붙어 나왔다.)
 *
 * 'Why this day?' 는 날마다 같은 순서: Your chart in plain words → What set the mark →
 * Also in the planets → Where each one lands → How the mark was set → In the background →
 * Calendar notes → How the marks work → For checking against an almanac(EN 은 쉬운 말만 — 한자 ·
 * 한글 · 로마자 · 점수 없이). 카드의 이유 칩을 누르면 접힘과 그 마지막 접힘을 열고 그 줄로 스크롤해
 * 강조한다.
 */
import { useRef, useState, type MouseEvent } from 'react'
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDay, PlainMonth, PlainReason } from '@/lib/calendar-engine/plain/plainTypes'
import {
  KIND_WORDS,
  diffDays,
  laterWord,
  longDate,
  relDay,
  say,
  shortDate,
  tagWords,
  ui,
} from '@/lib/calendar-engine/plain/plainWords'
import { googleCalendarLink } from '@/lib/calendar-engine/plain/ics'
import { Icon } from './icons'
import { DayStrip } from './DayStrip'
import { BAR_SCALE, EvidenceCard, WhatSet, WhyLine, barPct, tagClass } from './EvidenceCard'
import { cx, kindClass, nextDays, nextGoodIso, tense, type DayIndex } from './calendarView'
import styles from './FortuneCalendar.module.css'

/** 출생 시각을 넣는 곳(프로필). */
export const ADD_BIRTH_TIME_HREF = '/profile'

/** 'For checking against an almanac' 줄의 data-dkey — 엔진 키(한자 · 한글이 섞인다)를 ASCII 로. */
export const dkeyAttr = (key: string): string => encodeURIComponent(key)

/** 접힘 'What set the mark' 한 줄 — 부호 · 쉬운 이름 · 크기 · 'Counted N ways' · 고정 척도 막대. */
function MarkRow({ r, locale: L }: { r: PlainReason; locale: AppLocale }) {
  const glyph = r.tag.dir === 'lift' ? '+' : r.tag.dir === 'pull' ? '−' : '±'
  return (
    <li className={cx(styles.mkRow, tagClass(r))}>
      <span className={styles.mg} aria-hidden="true">
        {glyph}
      </span>
      <span className={styles.mt}>
        {r.long}
        {r.when ? ` · ${r.when}` : ''}
      </span>
      <span className={styles.tag}>{tagWords(r.tag, L)}</span>
      {r.ways && <span className={styles.mways}>{r.ways}</span>}
      <span className={styles.dbar} aria-hidden="true">
        <span className={styles.dbarL}>
          {r.pull > 0 && <i style={{ width: barPct(r.pull, BAR_SCALE) }} />}
        </span>
        <span className={styles.dbarMid} />
        <span className={styles.dbarR}>
          {r.lift > 0 && <i style={{ width: barPct(r.lift, BAR_SCALE) }} />}
        </span>
      </span>
    </li>
  )
}

export interface DayReadProps {
  day: PlainDay
  month: PlainMonth
  locale: AppLocale
  todayIso: string
  zone: string
  /** 하루를 세는 곳 — 'here' 지금 있는 곳(태어난 곳과 다르다) · 'born' 태어난 곳. */
  zoneRole: 'here' | 'born'
  /** 시계 고르기 열기 — 지금 있는 곳이 태어난 곳과 다를 때만(없으면 기준 줄은 글자만). */
  onClock?: (trigger: HTMLElement) => void
  timeUnknown: boolean
  /** 출생시각 미상일 때 도움 되는 오행이 시각과 무관한가 — 아니면 시간 줄이 'Depends on your birth hour'. */
  balanceStable: boolean
  idx: DayIndex
  where: 'sheet' | 'panel'
  onOpen: (iso: string, trigger?: HTMLElement | null) => void
  onClose?: () => void
  askHref: string
  askCaption: string
  onAsk: () => void
  onAddGoogle: (day: PlainDay) => void
  onAddIcs: (day: PlainDay) => void
  /** 무료 2027 미리보기 링크(성장 계획 #2) — 판매 플래그가 켜졌을 때만 서버가 넘긴다. */
  yearHref?: string
  /** 'Why this day?' 접힘이 열림(퍼널 calendar.why_open — 이름만). */
  onWhyOpen?: () => void
  /** 2027 미리보기 링크를 누름(퍼널 calendar.year_click — 이름만). */
  onYearClick?: () => void
  /** 'Share this day'(성장 계획 #5) — 내 달력에서만(예시 달은 넘기지 않는다). */
  onShare?: (day: PlainDay) => void
  /** 링크를 만드는 중인 날(버튼 잠금). */
  sharingIso?: string | null
}

export function DayHero({
  day,
  month,
  locale,
  as,
  sub = true,
}: {
  day: PlainDay
  month: PlainMonth
  locale: AppLocale
  as: 'h2' | 'h3'
  /** 'Compared with your other days in …' 줄 — 오늘 카드(격자 위)는 첫 화면을 아끼려고 뺀다. */
  sub?: boolean
}) {
  const H = as
  return (
    <div className={styles.hero}>
      <Icon id={day.k} className={cx(styles.ic, styles.big)} />
      <div>
        <H>{KIND_WORDS[day.k].title[locale]}</H>
        {sub && <p>{say.heroSub(day.k, month.name, locale)}</p>}
      </div>
    </div>
  )
}

export function DayRead(props: DayReadProps) {
  const { day, month, locale: L, todayIso, zone, idx, where } = props
  const [addOpen, setAddOpen] = useState(false)
  const [hl, setHl] = useState<string | null>(null)
  const foldRef = useRef<HTMLDetailsElement>(null)
  const detRef = useRef<HTMLDetailsElement>(null)
  const isToday = day.iso === todayIso
  const t = (s: string) => tense(s, isToday, L)
  const prevIso = idx.isos[idx.isos.indexOf(day.iso) - 1]
  const nextIso = idx.isos[idx.isos.indexOf(day.iso) + 1]
  const hasPrev = !!prevIso && diffDays(prevIso, day.iso) === 1
  const hasNext = !!nextIso && diffDays(day.iso, nextIso) === 1
  const ng = nextGoodIso(idx, day.iso, todayIso)
  const evs = month.events.filter((e) => e.d === day.d)
  const after = nextDays(idx, day.iso)
  const ngWhen = !ng
    ? ''
    : day.iso <= todayIso
      ? relDay(todayIso, ng, L)
      : laterWord(diffDays(day.iso, ng), L)
  const open = (iso: string) => (e: MouseEvent<HTMLElement>) => props.onOpen(iso, e.currentTarget)
  const w = day.why
  const ev = day.ev
  const sajuGroups = ev?.groups.filter((g) => g.system === 'saju') ?? []
  const astroGroups = ev?.groups.filter((g) => g.system === 'astrology') ?? []

  /**
   * 이유 칩 → 접힘 · 'For checking against an almanac' 을 열고 그 줄로 스크롤해 강조(포커스도 옮긴다).
   * 줄의 data-dkey 는 키를 인코딩한 값(dkeyAttr) — 엔진 키의 한자 · 한글이 DOM 에 그대로 남지 않게.
   */
  const showDetail = (key: string) => {
    setHl(key)
    if (foldRef.current) foldRef.current.open = true
    if (detRef.current) detRef.current.open = true
    requestAnimationFrame(() => {
      const row = Array.from(
        detRef.current?.querySelectorAll<HTMLElement>('[data-dkey]') ?? []
      ).find((el) => el.dataset.dkey === dkeyAttr(key))
      if (!row) return
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      row.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
      row.focus({ preventScroll: true })
    })
  }

  return (
    <>
      <div className={styles.drHead}>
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
        <span className={styles.when}>
          {longDate(day.iso, L)}
          {/* 읽을 때 날짜와 배지가 붙지 않게('December 16TODAY', 리뷰 P13f) — 화면에는 그대로. */}
          {isToday && <span className={styles.vh}>, </span>}
          {isToday && <span className={styles.badge}>{ui('todayBadge', L)}</span>}
        </span>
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

      {props.onClock ? (
        <button
          type="button"
          className={cx(styles.basis, styles.basisBtn)}
          aria-haspopup="dialog"
          onClick={(e) => props.onClock?.(e.currentTarget)}
        >
          {say.basisLine(zone, props.zoneRole, L)}
          <Icon id="right" className={styles.ic} />
        </button>
      ) : (
        <p className={styles.basis}>{say.basisLine(zone, props.zoneRole, L)}</p>
      )}

      <div className={cx(styles.drTop, kindClass(day.k))}>
        <DayHero day={day} month={month} locale={L} as="h3" />
        <p className={styles.line}>{t(day.line)}</p>
        {/* 왜 그런 날인지 — 엔진이 고른 사주 줄 · 점성 줄을 한 문장으로, 그리고 둘의 몫(10점). */}
        {ev && <WhyLine ev={ev} locale={L} />}
        {ev && <WhatSet sajuParts={ev.share.sajuParts} isToday={isToday} locale={L} />}
      </div>
      {/* 근거 줄은 접힘 안에(처음엔 닫힘) — <details>/<summary> 라 키보드(Enter · Space)로 연다. */}
      {ev && (
        <details className={styles.every}>
          <summary>
            {ui('seeEvery', L)} <Icon id="right" className={styles.ic} />
          </summary>
          <EvidenceCard ev={ev} locale={L} onDetail={showDetail} />
        </details>
      )}

      <div className={styles.lists}>
        {day.good.length > 0 && (
          <div>
            <h4>{ui('goodFor', L)}</h4>
            <ul>
              {day.good.map((g) => (
                <li key={g.t}>
                  <Icon id="yes" className={styles.ic} />
                  <span>{g.t}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {day.tryNot.length > 0 && (
          <div>
            <h4>{ui('tryNot', L)}</h4>
            <ul>
              {day.tryNot.map((x) => (
                <li key={x}>
                  <Icon id="ease" className={styles.ic} />
                  <span>{x}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {day.tip && (
        <p className={styles.tip}>
          <b>{ui('tip', L)}</b> {t(day.tip)}
        </p>
      )}

      <div className={styles.facts}>
        {day.hours ? (
          <div className={styles.r}>
            <span className={styles.ra}>{ui('smootherHours', L)}</span>
            <span className={styles.rb}>
              {say.hoursValue(day.hours, zone, props.zoneRole, L)}
              {props.timeUnknown && <small>{ui('hoursStableNote', L)}</small>}
            </span>
          </div>
        ) : (
          props.timeUnknown &&
          !props.balanceStable && (
            <div className={styles.r}>
              <span className={styles.ra}>{ui('smootherHours', L)}</span>
              <span className={styles.rb}>
                {ui('hoursDepends', L)} ·{' '}
                <a className={styles.addtime} href={ADD_BIRTH_TIME_HREF}>
                  {ui('addIt', L)}
                </a>
              </span>
            </div>
          )
        )}
        {evs.map((e) => (
          <div className={styles.r} key={`${e.kind}-${e.d}`}>
            <span className={styles.ra}>{ui('onCalendar', L)}</span>
            <span className={styles.rb}>{e.text}</span>
          </div>
        ))}
        {ng && (
          <div className={styles.r}>
            <span className={styles.ra}>
              {day.iso < todayIso ? ui('nextGoodFromToday', L) : ui('nextGoodDay', L)}
            </span>
            <span className={styles.rb}>
              <button type="button" className={styles.factLink} onClick={open(ng)}>
                {shortDate(ng, L)}
              </button>{' '}
              · {ngWhen}
            </span>
          </div>
        )}
      </div>

      {after.length > 0 && (
        <>
          <div className={styles.stripH}>
            <h3>{ui('daysAfter', L)}</h3>
          </div>
          <DayStrip days={after} locale={L} onOpen={props.onOpen} />
        </>
      )}

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.btn}
          aria-expanded={addOpen}
          onClick={() => setAddOpen((v) => !v)}
        >
          <Icon id="cal" className={styles.ic} />
          {ui('addToCalendar', L)}
        </button>
        <a className={cx(styles.btn, styles.ghost)} href={props.askHref} onClick={props.onAsk}>
          <Icon id="chat" className={styles.ic} />
          {ui('askAbout', L)}
        </a>
      </div>
      <p className={styles.askcap}>{props.askCaption}</p>
      {addOpen && (
        <div className={styles.addmenu}>
          <div className={styles.two}>
            <a
              className={cx(styles.btn, styles.ghost)}
              href={googleCalendarLink({ iso: day.iso, ...day.note }, L)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => props.onAddGoogle(day)}
            >
              {ui('googleCal', L)}
            </a>
            <button
              type="button"
              className={cx(styles.btn, styles.ghost)}
              onClick={() => props.onAddIcs(day)}
            >
              {ui('appleOutlook', L)}
            </button>
          </div>
          <p>{ui('addNote', L)}</p>
        </div>
      )}
      {props.onShare && (
        <button
          type="button"
          className={cx(styles.btn, styles.ghost, styles.wide, styles.shareBtn)}
          data-share="day"
          disabled={props.sharingIso === day.iso}
          aria-busy={props.sharingIso === day.iso || undefined}
          onClick={() => props.onShare?.(day)}
        >
          <Icon id="share" className={styles.ic} />
          {props.sharingIso === day.iso ? ui('shareMaking', L) : ui('shareDay', L)}
        </button>
      )}

      <details
        className={styles.fold}
        ref={foldRef}
        onToggle={(e) => {
          if (e.currentTarget.open) props.onWhyOpen?.()
        }}
      >
        <summary>
          {ui('whyTitle', L)} <Icon id="right" className={styles.ic} />
        </summary>
        <div className={styles.whyb}>
          {month.chart && (
            <>
              <h4>{ui('whyYou', L)}</h4>
              <div className={styles.you}>
                {month.chart.rows.map((r) => (
                  <p key={r.label}>
                    <b>{r.label}:</b> {r.text}
                  </p>
                ))}
                <p className={styles.small}>{month.chart.note}</p>
                {props.timeUnknown && <p className={styles.small}>{ui('tuFoldLine', L)}</p>}
              </div>
            </>
          )}
          {ev && (
            <>
              <h4>{ui('whySetMark', L)}</h4>
              <p className={styles.small}>{ui('whySetMarkNote', L)}</p>
              <div className={styles.scale} aria-hidden="true">
                <span>{ui('scalePulls', L)}</span>
                <span>{ui('scaleLifts', L)}</span>
              </div>
              <h5>
                <Icon id="pillars" className={styles.ic} />
                {ui('evFromSaju', L)}
              </h5>
              <ul className={styles.marks}>
                {sajuGroups.map((g) => (
                  <MarkRow key={g.key} r={g} locale={L} />
                ))}
              </ul>
              <h5>
                <Icon id="orbit" className={styles.ic} />
                {ui('evFromAstro', L)}
              </h5>
              {astroGroups.length > 0 ? (
                <ul className={styles.marks}>
                  {astroGroups.map((g) => (
                    <MarkRow key={g.key} r={g} locale={L} />
                  ))}
                </ul>
              ) : (
                <p className={styles.small}>{ui('whyNoAstroTop8', L)}</p>
              )}
              {ev.also.length > 0 && (
                <>
                  <h4>{ui('whyAlso', L)}</h4>
                  <p className={styles.small}>{ui('whyAlsoNote', L)}</p>
                  <ul className={styles.also}>
                    {ev.also.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </>
              )}
              {ev.agree.length > 0 && (
                <>
                  <h4>{ui('whyAgree', L)}</h4>
                  {ev.agree.map((s, i) => (
                    <p key={i}>{s}</p>
                  ))}
                </>
              )}
            </>
          )}
          <h4>{ui('whyGrade', L)}</h4>
          {w.grade.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
          {ev && (
            <p>
              <b>{ui('shareLabel', L)}</b> <span className={styles.share}>{ev.share.text}</span>
            </p>
          )}
          {w.theme.map((s, i) => (
            <p key={i}>{t(s)}</p>
          ))}
          {day.hours && <p className={styles.small}>{ui('hoursNote', L)}</p>}
          <p className={styles.small}>
            <a className={styles.foldLink} href="/calendar/how">
              {ui('howDecides', L)}
            </a>
          </p>
          {w.background.length > 0 && (
            <>
              <h4>{ui('whyBackground', L)}</h4>
              <div className={styles.ladder}>
                {w.background.map((r) => (
                  <div className={styles.r} key={r.label}>
                    <span className={styles.ra}>{r.label}</span>
                    <span>{r.text}</span>
                  </div>
                ))}
              </div>
              <p className={styles.small}>{ui('backgroundNote', L)}</p>
            </>
          )}
          {w.notes.length > 0 && (
            <>
              <h4>{ui('whyNotes', L)}</h4>
              {w.notes.map((s, i) => (
                <p key={i}>{s}</p>
              ))}
            </>
          )}
          <h4>{ui('howMarks', L)}</h4>
          <p>{ui('howMarksText', L)}</p>
          {w.details.length > 0 && (
            <details className={styles.readers} ref={detRef}>
              <summary>
                {ui('chartDetails', L)} <Icon id="right" className={styles.ic} />
              </summary>
              <dl>
                {w.details.map((r, i) => {
                  const on = !!r.key && r.key === hl
                  return (
                    <div key={`${r.key ?? r.label}-${i}`} style={{ display: 'contents' }}>
                      <dt
                        data-dkey={r.key ? dkeyAttr(r.key) : undefined}
                        tabIndex={r.key ? -1 : undefined}
                        className={on ? styles.hl : undefined}
                      >
                        {r.label}
                      </dt>
                      <dd className={on ? styles.hl : undefined}>
                        {r.head && (
                          <>
                            <b>{r.head}</b> ·{' '}
                          </>
                        )}
                        {r.text}
                        {r.link === 'addTime' && (
                          <>
                            {' '}
                            <a className={styles.addtime} href={ADD_BIRTH_TIME_HREF}>
                              {ui('addBirthTime', L)}
                            </a>
                          </>
                        )}
                      </dd>
                    </div>
                  )
                })}
              </dl>
            </details>
          )}
        </div>
      </details>
      {props.yearHref && (
        <p className={styles.small}>
          <a
            className={styles.foldLink}
            href={props.yearHref}
            data-cross="year"
            referrerPolicy="origin"
            onClick={props.onYearClick}
          >
            {ui('yearLink', L)}
          </a>
        </p>
      )}
      <p className={styles.promise}>{ui('promise', L)}</p>
    </>
  )
}
