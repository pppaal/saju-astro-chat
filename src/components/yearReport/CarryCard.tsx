/* 가져갈 한 줄 — 어두운 카드, 칩마다 구간 날짜(또렷 = 보라, 섞임 = 연보라). */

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
                '보라색 칩은 또렷한 구간, 연보라색 칩은 섞인 구간이에요.',
                'Violet chips are clear stretches; lilac ones are mixed.'
              )
            : tones.has('clear')
              ? L('보라색 칩은 또렷한 구간이에요.', 'Violet chips are clear stretches.')
              : L('연보라색 칩은 섞인 구간이에요.', 'Lilac chips are mixed stretches.')}
        </p>
      ) : null}
    </section>
  )
}
