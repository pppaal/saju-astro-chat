'use client'

/* 달마다 — 달 칩 · 달 머리(앞뒤) · 한 줄 · 사주 달 이름표 · 50px 칸 달력(한 장 달력과 같은 색) ·
   그 달의 구간과 표시한 날 · Try. 표시한 날 칸을 누르면 날 시트. */

import { useEffect, useRef } from 'react'
import {
  defaultMonthKey,
  type ViewCell,
  type ViewLang,
  type ViewMonth,
  type YearCalendarView,
} from '@/lib/destiny/yearReport/calendarViewTypes'
import { MONTHS_ID, useYearCalendar } from './YearCalendarContext'
import { DateTile, IconChev, IconLeft, IconRight, Pill, cx, pick } from './ui'
import styles from './yearCalendar.module.css'

const WEEK = {
  en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  ko: ['일', '월', '화', '수', '목', '금', '토'],
} as const

export default function MonthByMonth({
  view,
  lang,
}: {
  view: Pick<YearCalendarView, 'months' | 'order' | 'days'>
  lang: ViewLang
}) {
  const { month, setMonth, today } = useYearCalendar()
  const L = (ko: string, en: string) => pick(lang, ko, en)
  const key = month ?? defaultMonthKey(view, today)
  const cur = view.months.find((m) => m.key === key) ?? view.months[0]
  const chipsRef = useRef<HTMLDivElement>(null)

  // 고른 칩을 가운데로(페이지는 움직이지 않게 가로 스크롤만).
  useEffect(() => {
    const box = chipsRef.current
    const on = box?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (box && on) box.scrollLeft = on.offsetLeft - box.clientWidth / 2 + on.clientWidth / 2
  }, [key])

  if (!cur) return null
  return (
    <section id={MONTHS_ID} style={{ scrollMarginTop: 8 }} aria-labelledby="yr-months-h">
      <h2 id="yr-months-h" className={styles.h2}>
        {L('달마다', 'Month by month')}
      </h2>
      <p className={styles.lede}>
        {L(
          '표시한 날을 누르면 한 줄 읽기와 이유가 나와요.',
          'Tap a marked day for a one-line reading and the reasons.'
        )}
      </p>
      <div className={styles.mchips} role="tablist" ref={chipsRef} aria-label={L('달', 'Months')}>
        {view.months.map((m) => (
          <button
            key={m.key}
            type="button"
            role="tab"
            aria-selected={m.key === cur.key}
            aria-controls="yr-mpanel"
            onClick={() => setMonth(m.key)}
          >
            {m.chip}
          </button>
        ))}
      </div>
      <MonthPanel m={cur} lang={lang} today={today} onGo={setMonth} />
    </section>
  )
}

function MonthPanel({
  m,
  lang,
  today,
  onGo,
}: {
  m: ViewMonth
  lang: ViewLang
  today: string
  onGo: (key: string) => void
}) {
  const L = (ko: string, en: string) => pick(lang, ko, en)
  const weeks: Array<Array<ViewCell | null>> = []
  let row: Array<ViewCell | null> = Array.from({ length: m.lead }, () => null)
  for (const c of m.cells) {
    row.push(c)
    if (row.length === 7) {
      weeks.push(row)
      row = []
    }
  }
  if (row.length) weeks.push([...row, ...Array.from({ length: 7 - row.length }, () => null)])

  return (
    <div
      className={styles.mpanel}
      id="yr-mpanel"
      role="tabpanel"
      aria-label={`${m.name} ${m.year}`}
    >
      <div className={styles.mpHead}>
        <h3>
          {m.name} <span>{m.year}</span>
        </h3>
        <div className={styles.mpNav}>
          <button
            type="button"
            className={styles.iconbtn}
            disabled={!m.prev}
            onClick={() => m.prev && onGo(m.prev)}
            aria-label={L('이전 달', 'Previous month')}
          >
            <IconLeft />
          </button>
          <button
            type="button"
            className={styles.iconbtn}
            disabled={!m.next}
            onClick={() => m.next && onGo(m.next)}
            aria-label={L('다음 달', 'Next month')}
          >
            <IconRight />
          </button>
        </div>
      </div>
      {m.line ? <p className={styles.mpLine}>{m.line}</p> : null}
      {m.saju.length ? (
        <p className={styles.mpSaju}>
          {L('사주 달:', 'Saju month:')}
          {m.saju.map((s) => (
            <span key={`${s.hanja}-${s.text}`}>
              {/* 간지 한자는 KO 만 — EN 은 글(Water Tiger month)에 이미 이름이 있다. */}
              {lang === 'ko' ? <b>{s.hanja}</b> : null}
              {s.text}
            </span>
          ))}
        </p>
      ) : null}
      <div className={styles.bg}>
        <div className={styles.wk} aria-hidden="true">
          {WEEK[lang].map((w, i) => (
            <span key={i}>{w}</span>
          ))}
        </div>
        {weeks.map((w, i) => (
          <div key={i} className={styles.week}>
            {w.map((c, j) =>
              c ? (
                <Cell key={c.date} c={c} today={today} />
              ) : (
                <div key={`e${j}`} className={styles.c} />
              )
            )}
          </div>
        ))}
      </div>
      {m.items.length ? (
        <div className={styles.mpItems}>
          {m.items.map((it) => (
            <Item key={it.key} it={it} />
          ))}
        </div>
      ) : null}
      {m.try ? (
        <div className={styles.try}>
          <b>{L('해 볼 것', 'Try')}</b>
          {m.try}
        </div>
      ) : null}
    </div>
  )
}

function Cell({ c, today }: { c: ViewCell; today: string }) {
  const { openDay } = useYearCalendar()
  const cls = cx(
    styles.c,
    c.out && styles.out,
    c.tone && styles.band,
    c.tone && styles[c.tone],
    c.rs && styles.rs,
    c.re && styles.re,
    c.mark && styles[c.mark],
    c.date === today && styles.today
  )
  if (c.ref)
    return (
      <button
        type="button"
        className={cls}
        data-iso={c.date}
        aria-label={c.label ?? undefined}
        onClick={() => openDay(c.ref!)}
      >
        <span className={styles.n}>{c.day}</span>
        <span className={styles.dot} />
      </button>
    )
  return (
    <div className={cls} data-iso={c.date}>
      <span className={styles.n}>{c.day}</span>
    </div>
  )
}

function Item({ it }: { it: ViewMonth['items'][number] }) {
  const { openDay } = useYearCalendar()
  if (it.kind === 'day')
    return (
      <button type="button" className={styles.item} onClick={() => openDay(it.ref)}>
        <DateTile tile={it.tile} />
        <span>
          <span className={styles.t}>{it.title}</span>
          <span className={styles.itemLine}>{it.line}</span>
        </span>
        <span className={styles.go}>
          <IconChev />
        </span>
      </button>
    )
  return (
    <a className={styles.item} href={`#${it.anchor}`}>
      <span className={styles.rng}>
        {it.fromLabel}
        <br />–<br />
        {it.toLabel}
      </span>
      <span>
        <Pill tone={it.kind === 'call' ? 'call' : it.tone}>{it.pill}</Pill>
        <br />
        <span className={styles.t}>{it.title}</span>
      </span>
      <span className={styles.go}>
        <IconChev />
      </span>
    </a>
  )
}
