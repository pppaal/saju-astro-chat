'use client'

/* your call 카드 — 두 읽기가 만나지 않는 구간들(쉬는 때도, 좋고 나쁨도 아니다). */

import type { ViewLang, ViewYourCall } from '@/lib/destiny/yearReport/calendarViewTypes'
import { Pill, WhyFold, pick } from './ui'
import styles from './yearCalendar.module.css'

export default function YourCallCard({ yc, lang }: { yc: ViewYourCall; lang: ViewLang }) {
  const L = (ko: string, en: string) => pick(lang, ko, en)
  return (
    <article className={styles.st} id="yr-yourcall" aria-labelledby="yr-yourcall-t">
      <div className={styles.stTop}>
        <Pill tone="call">{L('내가 정하는 때', 'Your call')}</Pill>
        <span className={styles.area}>{yc.countLabel}</span>
      </div>
      <h3 id="yr-yourcall-t" className={styles.stTitle}>
        {yc.title}
      </h3>
      <ul className={styles.stCalls}>
        {yc.spans.map((c) => (
          <li key={c.ref}>
            <b>{c.rangeLabel}</b>
            <span className={styles.callPull}>{c.pulls}</span>
          </li>
        ))}
      </ul>
      <p className={styles.stLine}>{yc.line}</p>
      <p className={styles.stDo}>{yc.do}</p>
      <WhyFold
        summary={L('왜 "내가 정하는 때"인가요?', 'Why “your call”?')}
        lang={lang}
        rows={[
          { label: L('사주 쪽', 'Saju side'), text: yc.whySaju, tags: yc.tagsSaju },
          { label: L('하늘 쪽', 'Sky side'), text: yc.whySky, tags: yc.tagsSky },
          {
            label: L('왜 내가 정하나요', 'Why “your call”'),
            text: L(
              '두 읽기 중 하나만 바쁘거나, 서로 다른 삶의 쪽을 봐요. 좋고 나쁨이 아니에요.',
              'Only one of the two readings is busy here, or they look at different parts of life. Neither is good or bad.'
            ),
          },
        ]}
      />
    </article>
  )
}
