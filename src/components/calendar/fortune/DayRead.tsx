'use client'

/**
 * 하루 읽기 — 모바일 바텀 시트와 데스크톱 고정 패널이 같은 내용을 쓴다.
 * 순서(프로토타입 그대로): 날짜 머리 → 등급 · 한 줄(day cross v2) → Good for / Try not to →
 * Tip → 시간 · 달력 메모 · 다음 좋은 날 → 그다음 날들 → 내 캘린더에 넣기 · 이날 물어보기 →
 * 'Why this day?'(사주×점성이 먼저, Chart details 가 맨 끝).
 */
import { useState, type MouseEvent } from 'react'
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import {
  KIND_WORDS,
  diffDays,
  laterWord,
  longDate,
  relDay,
  say,
  shortDate,
  ui,
} from '@/lib/calendar-engine/plain/plainWords'
import { googleCalendarLink } from '@/lib/calendar-engine/plain/ics'
import { Icon } from './icons'
import { DayStrip } from './DayStrip'
import { cx, kindClass, nextDays, nextGoodIso, tense, type DayIndex } from './calendarView'
import styles from './FortuneCalendar.module.css'

export interface DayReadProps {
  day: PlainDay
  month: PlainMonth
  locale: AppLocale
  todayIso: string
  zone: string
  timeUnknown: boolean
  idx: DayIndex
  where: 'sheet' | 'panel'
  onOpen: (iso: string, trigger?: HTMLElement | null) => void
  onClose?: () => void
  askHref: string
  askCaption: string
  onAsk: () => void
  onAddGoogle: (day: PlainDay) => void
  onAddIcs: (day: PlainDay) => void
}

export function DayHero({
  day,
  month,
  locale,
  as,
}: {
  day: PlainDay
  month: PlainMonth
  locale: AppLocale
  as: 'h2' | 'h3'
}) {
  const H = as
  return (
    <div className={styles.hero}>
      <Icon id={day.k} className={cx(styles.ic, styles.big)} />
      <div>
        <H>{KIND_WORDS[day.k].title[locale]}</H>
        <p>{say.heroSub(day.k, month.name, locale)}</p>
      </div>
    </div>
  )
}

export function DayRead(props: DayReadProps) {
  const { day, month, locale: L, todayIso, zone, idx, where } = props
  const [addOpen, setAddOpen] = useState(false)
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

      <div className={cx(styles.drTop, kindClass(day.k))}>
        <DayHero day={day} month={month} locale={L} as="h3" />
        {day.lean && (
          <p className={styles.lean}>{ui(day.lean === 'bright' ? 'leanBright' : 'leanSlow', L)}</p>
        )}
        <p className={styles.line}>{t(day.line)}</p>
        {day.caption && <p className={styles.caption}>{t(day.caption)}</p>}
      </div>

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
        {props.timeUnknown ? (
          <div className={styles.r}>
            <span className={styles.ra}>{ui('smootherHours', L)}</span>
            <span className={styles.rb}>{ui('hoursHidden', L)}</span>
          </div>
        ) : (
          day.hours && (
            <div className={styles.r}>
              <span className={styles.ra}>{ui('smootherHours', L)}</span>
              <span className={styles.rb}>{say.hoursValue(day.hours, zone, L)}</span>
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
              href={googleCalendarLink({ iso: day.iso, ...day.note })}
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

      <details className={styles.fold}>
        <summary>
          {ui('whyTitle', L)} <Icon id="right" className={styles.ic} />
        </summary>
        <div className={styles.whyb}>
          {w.cross.length > 0 && (
            <>
              {/* 하늘 접점이 없는 날은 '사주와 점성' 이 아니라 '내 사주' — 제목도 그날 시제로. */}
              <h4>{t(ui(w.crossSky ? 'whyCross' : 'whyCrossSaju', L))}</h4>
              {w.cross.map((s, i) => (
                <p key={i} className={i === 0 ? styles.crossFirst : undefined}>
                  {t(s)}
                </p>
              ))}
            </>
          )}
          <h4>{ui('whyGrade', L)}</h4>
          {w.grade.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
          {day.hours && !props.timeUnknown && <p className={styles.small}>{ui('hoursNote', L)}</p>}
          {w.theme.length > 0 && (
            <>
              <h4>{t(ui('whyTheme', L))}</h4>
              {w.theme.map((s, i) => (
                <p key={i}>{t(s)}</p>
              ))}
            </>
          )}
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
            <details className={styles.readers}>
              <summary>
                {ui('chartDetails', L)} <Icon id="right" className={styles.ic} />
              </summary>
              <dl>
                {w.details.map((r) => (
                  <div key={r.label} style={{ display: 'contents' }}>
                    <dt>{r.label}</dt>
                    <dd>{r.text}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </div>
      </details>
      <p className={styles.promise}>{ui('promise', L)}</p>
    </>
  )
}
