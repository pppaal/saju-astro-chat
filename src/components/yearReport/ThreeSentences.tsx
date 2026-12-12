/* 세 문장 — 한 해를 세 문장으로, 그 아래 "지금" 카드. */

import type { ReactNode } from 'react'
import type { ViewLang } from '@/lib/destiny/yearReport/calendarViewTypes'
import { pick } from './ui'
import styles from './yearCalendar.module.css'

export default function ThreeSentences({
  lang,
  sentences,
  children,
}: {
  lang: ViewLang
  sentences: string[]
  children?: ReactNode
}) {
  return (
    <section className={styles.three} aria-labelledby="yr-three">
      <h2 id="yr-three" className={styles.h2}>
        {pick(lang, '세 문장으로 보는 나의 해', `Your year in ${sentences.length} sentences`)}
      </h2>
      <ol>
        {sentences.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      {children}
    </section>
  )
}
