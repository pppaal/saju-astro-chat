'use client'

/* 한 장 달력 — 14달 작은 달력(390px 2칸 · 600px 3칸 · 720px 4칸). 달을 누르면 달마다 칸에서 연다. */

import type { ViewLang, ViewMonth } from '@/lib/destiny/yearReport/calendarViewTypes'
import { useYearCalendar } from './YearCalendarContext'
import { Legend, MiniMonth, pick } from './ui'
import styles from './yearCalendar.module.css'

export default function WallCalendar({
  lang,
  year,
  months,
}: {
  lang: ViewLang
  year: number
  months: ViewMonth[]
}) {
  const { goMonth } = useYearCalendar()
  const L = (ko: string, en: string) => pick(lang, ko, en)
  return (
    <section id="yr-wall" aria-labelledby="yr-wall-h">
      <h2 id="yr-wall-h" className={styles.h2}>
        {L(`한 장으로 보는 나의 ${year}`, `Your ${year} on one page`)}
      </h2>
      <p className={styles.lede}>{L('달을 누르면 열려요.', 'Tap a month to open it.')}</p>
      <Legend lang={lang} />
      <div className={styles.wallGrid}>
        {months.map((m) => (
          <MiniMonth
            key={m.key}
            month={m}
            lang={lang}
            onOpen={goMonth}
            openLabel={L(`${m.year}년 ${m.name} 열기`, `Open ${m.name} ${m.year}`)}
          />
        ))}
      </div>
    </section>
  )
}
