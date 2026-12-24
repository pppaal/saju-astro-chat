/* 가져갈 한 줄 — 칩마다 구간 날짜(또렷 = 진한 파랑, 섞임 = 줄무늬). */

import type { ViewLang, YearCalendarView } from '@/lib/destiny/yearReport/calendarViewTypes'
import { pick } from './ui'
import styles from './yearCalendar.module.css'

export default function CarryCard({
  carry,
  lang,
}: {
  carry: YearCalendarView['carry']
  lang: ViewLang
}) {
  const L = (ko: string, en: string) => pick(lang, ko, en)
  const tones = new Set(carry.chips.map((c) => c.tone))
  return (
    <section className={styles.carry} aria-labelledby="yr-carry">
      <p className={styles.kicker}>{L('한 줄로 보는 나의 해', 'Your year in one line')}</p>
      <h2 id="yr-carry">{carry.line}</h2>
      {carry.chips.length ? (
        <ol>
          {carry.chips.map((c, i) => (
            <li key={`${i}-${c.label}`}>
              <b>{c.label}</b>
              <span className={styles[c.tone]}>{c.range}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {carry.chips.length ? (
        <p>
          {tones.size > 1
            ? L(
                '진한 파란색은 또렷한 구간, 줄무늬는 섞인 구간이에요.',
                'Dark blue marks clear stretches; stripes mark mixed ones.'
              )
            : tones.has('clear')
              ? L('진한 파란색은 또렷한 구간이에요.', 'Dark blue marks clear stretches.')
              : L('줄무늬는 섞인 구간이에요.', 'Stripes mark mixed stretches.')}
        </p>
      ) : null}
    </section>
  )
}
