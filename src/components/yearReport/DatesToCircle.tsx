'use client'

/* 동그라미 칠 날 셋 — 가장 강한 구간들의 정점 날. 달력에 넣기 + "Why this day?". */

import { Button } from '@/components/site/Button'
import type { ViewLang, YearCalendarView } from '@/lib/destiny/yearReport/calendarViewTypes'
import { useYearCalendar } from './YearCalendarContext'
import { AddButtons, DateTile, Pill, pick } from './ui'
import styles from './yearCalendar.module.css'

const PILL = {
  clear: { ko: '또렷한 구간', en: 'Clear stretch' },
  mixed: { ko: '섞인 구간', en: 'Mixed stretch' },
} as const

export default function DatesToCircle({
  view,
  lang,
  stamp,
}: {
  view: Pick<YearCalendarView, 'top3' | 'days'>
  lang: ViewLang
  stamp: string
}) {
  const { openDay, icsHref } = useYearCalendar()
  const L = (ko: string, en: string) => pick(lang, ko, en)
  const n = view.top3.length
  if (!n) return null
  return (
    <section id="yr-dates" aria-labelledby="yr-dates-h">
      <h2 id="yr-dates-h" className={styles.h2}>
        {L(`동그라미 칠 날 ${n}개`, n === 1 ? 'Circle this date' : `Circle these ${n} dates`)}
      </h2>
      <p className={styles.lede}>
        {L(
          '가장 강한 구간들의 정점 날이에요. 휴대폰 달력에 넣어 두세요.',
          'The peak days of your strongest stretches. Add them to your phone.'
        )}
      </p>
      <div className={styles.dates3}>
        {view.top3.map(({ ref, tone }) => {
          const d = view.days[ref]
          if (!d) return null
          return (
            <article key={ref} className={styles.d3}>
              <div className={styles.d3Top}>
                <DateTile tile={d.tile} />
                <div>
                  <h3>{d.title}</h3>
                  <Pill tone={tone}>
                    {PILL[tone][lang]}
                    {d.around ? L(' · 무렵', ' · around') : ''}
                  </Pill>
                </div>
              </div>
              <p>{d.line}</p>
              {d.ics ? <AddButtons ev={d.ics} stamp={stamp} href={icsHref?.(ref)} /> : null}
              <div className={styles.selfStart}>
                <Button kind="quiet" onClick={() => openDay(ref)}>
                  {L('왜 이 날인가요?', 'Why this day?')}
                </Button>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
