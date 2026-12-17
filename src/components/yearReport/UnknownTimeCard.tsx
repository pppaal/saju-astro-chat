/* 정직한 한계 — 출생 시각(또는 차트)을 몰라서 이 달력이 볼 수 없는 것. 엔진 목록 그대로. */

import type { ViewLang, YearCalendarView } from '@/lib/destiny/yearReport/calendarViewTypes'
import { Tags, cx, pick } from './ui'
import styles from './yearCalendar.module.css'

export default function UnknownTimeCard({
  unknown,
  lang,
}: {
  unknown: NonNullable<YearCalendarView['unknown']>
  lang: ViewLang
}) {
  return (
    <section className={styles.unknown} id="yr-unknown" aria-labelledby="yr-unknown-h">
      <p className={styles.kicker}>{pick(lang, '정직한 한계', 'Honest limits')}</p>
      <h2 id="yr-unknown-h" className={cx(styles.h2, styles.mt6)}>
        {unknown.title}
      </h2>
      <ul>
        {unknown.items.map((x) => (
          <li key={x.text}>
            <span>
              {x.text}
              <Tags list={x.tags} lang={lang} />
            </span>
          </li>
        ))}
      </ul>
      <p className={styles.fine}>{unknown.tail}</p>
    </section>
  )
}
