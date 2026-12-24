/**
 * 달력의 틀 — 그날 표시와 이유가 오기 전에 먼저 보내는 화면(캘린더 속도, 2026-12).
 *
 * 처음 온 사람의 달은 서버가 몇백 ms 를 계산한다. 그동안 빈 화면 대신, 계산이 필요 없는 것을 먼저
 * 보인다: 누구의 차트인지 · 이번 달 이름 · 날짜 숫자 · 오늘. 표시(해 · 별 · 구름)와 문장은
 * 그리지 않는다 — 아직 모르는 것을 아는 것처럼 보이지 않게, 자리만 비워 둔다.
 *
 * 크기: 진짜 달력(FortuneCalendar)과 같은 CSS 모듈의 같은 상자를 쓴다. 달력이 오면 자리가 그대로다.
 * 오늘 카드만 글 길이에 따라 달라서 가장 흔한 모양(한 줄 · 이유 두 줄 · 'Next good day' — 휴대폰에서
 * 이유의 94 %, 다음 좋은 날 66 %)으로 잡는다. 다른 모양이면 아래 달 카드가 한두 줄만큼만 움직인다.
 *
 * 서버에서만 그린다('use client' 없음) — 자바스크립트를 기다리지 않는다. data-iso · data-k · 버튼이
 * 없어 진짜 달력으로 오해할 것이 없다. 순수(시계를 읽지 않는다 — todayIso 를 받는다). 선 그림은 쓰는
 * 것만 싣는다: 틀이 작아야 서버가 첫 조각에 함께 보낸다(React 는 12.8 KB 가 넘으면 나눠 보낸다).
 */
import type { CSSProperties } from 'react'
import type { AppLocale } from '@/i18n/localeSwitch'
import { dowHeads, monthName, say, ui } from '@/lib/calendar-engine/plain/plainWords'
import { Icon, IconSprite } from './icons'
import { markInk } from './markInk'
import { KeyLine } from './KeyLine'
import { cx, whoParts } from './calendarView'
import styles from './FortuneCalendar.module.css'
import frame from './calendarFrame.module.css'

/** 줄바꿈 없는 빈칸 — 글이 없어도 줄 높이는 남는다. */
const NBSP = '\u00a0'

/** 달을 넘기는 두 화살표 — 자리만, 아직 누를 수 없다. */
const ARROWS = ['left', 'right'] as const

export interface CalendarFrameProps {
  locale: AppLocale
  /** 하루를 세는 존의 오늘 'YYYY-MM-DD' — 모르면 날짜 없는 칸만(크기는 같다). */
  todayIso?: string | null
  /** 머리글의 '내 차트' 줄 원본(plainWho) — 모르면 자리만. */
  who?: string | null
  timeUnknown?: boolean
}

/** 글 한 줄 자리 — 빈 글자 한 줄이라 높이가 감싼 글 칸의 줄 높이 그대로다(막대는 그 위에 얹는다). */
function Bar({ width }: { width: string }) {
  return (
    <span className={frame.bar} style={{ '--w': width } as CSSProperties}>
      {NBSP}
    </span>
  )
}

function monthOf(todayIso: string) {
  const [y, m, d] = todayIso.split('-').map(Number)
  return {
    y,
    m,
    today: d,
    len: new Date(Date.UTC(y, m, 0)).getUTCDate(),
    firstDow: new Date(Date.UTC(y, m - 1, 1)).getUTCDay(),
  }
}

export default function CalendarFrame({
  locale: L,
  todayIso = null,
  who = null,
  timeUnknown = false,
}: CalendarFrameProps) {
  const month = todayIso ? monthOf(todayIso) : null
  const chart = who ? whoParts(who, false) : null
  // 달을 모르면 다섯 줄 — 가장 흔한 달 모양.
  const cells = month ? month.len : 35

  return (
    <div
      className={cx(styles.root, frame.root)}
      style={markInk}
      aria-busy="true"
      data-testid="calendar-frame"
    >
      <IconSprite lines={ARROWS} />
      <p className={styles.vh} role="status">
        {ui('loadingCalendar', L)}
      </p>
      <div>
        <div>
          <p className={styles.who}>
            <b>{ui('yourChart', L)}</b>
            {chart
              ? chart.city
                ? say.bornLine(chart.city, chart.date, chart.time, L)
                : [chart.date, chart.time].filter(Boolean).join(' · ')
              : NBSP}
          </p>
          {/* 진짜 첫 줄은 사람마다 다르다('… born on a Fire day …') — 길이가 거의 같은 이 문장이 자리만
              잡고, 글자는 보이지 않는다(문장이 바뀌어 보이지 않게). */}
          <p className={styles.lede} aria-hidden="true">
            <span className={frame.ghost}>{ui(timeUnknown ? 'ledeNoTime' : 'lede', L)}</span>
          </p>
        </div>

        <div className={styles.main}>
          <div className={styles.col}>
            <section className={cx(styles.card, styles.todayCard)} aria-hidden="true">
              <div className={cx(styles.press, styles.tbtn)}>
                <span className={styles.thead}>
                  <span className={styles.chip}>
                    <span className={styles.cb}>{ui('today', L)}</span>
                    <span className={styles.cn}>{month?.today ?? NBSP}</span>
                  </span>
                  <span className={styles.vline}>
                    <span className={cx(styles.verdict, frame.verdict)}>
                      <Bar width="100%" />
                    </span>
                  </span>
                </span>
                <span className={styles.say}>
                  <Bar width="78%" />
                </span>
                <span className={styles.why}>
                  <Bar width="92%" />
                  <Bar width="48%" />
                </span>
              </div>
              <div className={cx(styles.press, styles.ng)}>
                <Bar width="46%" />
              </div>
            </section>
            <div className={cx(styles.card, styles.panel, frame.panel)} aria-hidden="true">
              <span className={styles.say}>
                <Bar width="70%" />
                <Bar width="96%" />
                <Bar width="88%" />
                <Bar width="54%" />
              </span>
            </div>
          </div>

          <div className={styles.col}>
            <section className={cx(styles.card, styles.monthCard)}>
              <div className={styles.mhead}>
                <p className={styles.mtitle}>
                  {month ? (
                    <>
                      <span>{monthName(month.m, L)}</span>{' '}
                      <span className={styles.yr}>{month.y}</span>
                    </>
                  ) : (
                    NBSP
                  )}
                </p>
                <div className={cx(styles.arrows, frame.off)} aria-hidden="true">
                  {ARROWS.map((id) => (
                    <span key={id}>
                      <Icon id={id} className={styles.arrow} />
                    </span>
                  ))}
                </div>
              </div>
              <KeyLine locale={L} waiting />
              <div className={styles.grid} aria-hidden="true">
                {dowHeads(L).map((d, i) => (
                  <span key={`w${i}`} className={styles.wd}>
                    {L === 'ko' ? d : d.charAt(0)}
                  </span>
                ))}
                {Array.from({ length: month?.firstDow ?? 0 }, (_, i) => (
                  <span key={`b${i}`} className={styles.blank} />
                ))}
                {Array.from({ length: cells }, (_, i) => (
                  <span
                    key={i}
                    className={cx(
                      styles.press,
                      styles.cell,
                      month !== null && i + 1 === month.today && styles.isToday,
                      month !== null && i + 1 < month.today && styles.isPast
                    )}
                  >
                    {month && <span className={styles.num}>{i + 1}</span>}
                  </span>
                ))}
              </div>
              <p className={styles.mnote} aria-hidden="true">
                <span className={frame.ghost}>{ui('tapWhy', L)}</span>
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
