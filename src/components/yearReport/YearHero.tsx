/* 리포트 머리 — 인장 · 해 이름 · 머리 한 줄(강조 한 낱말) · 쉬운 설명 · 받는 것 칩. */

import type { ReactNode } from 'react'
import type { YearCalendarView } from '@/lib/destiny/yearReport/calendarViewTypes'
import { cx, pick, sealFor } from './ui'
import styles from './yearCalendar.module.css'

export function SealRow({
  seal,
  title,
  sub,
  compact = false,
}: {
  seal: [string, string]
  title: ReactNode
  sub: ReactNode
  /** /2027 미리보기 첫 화면 — 작은 도장 + 한 줄('해 이름 · 한 줄'), 좁으면 글처럼 이어 접힌다. */
  compact?: boolean
}) {
  return (
    <div className={cx(styles.yearrow, compact && styles.yearrowCompact)}>
      <span className={styles.seal} aria-hidden="true">
        {seal[0]}
        <br />
        {seal[1]}
      </span>
      <div>
        <b>{title}</b>
        {compact ? '\u00a0· ' : null}
        <span>{sub}</span>
      </div>
    </div>
  )
}

export default function YearHero({ view }: { view: YearCalendarView }) {
  const { lang } = view
  const L = (ko: string, en: string) => pick(lang, ko, en)
  return (
    <section className={styles.hero} aria-labelledby="yr-headline">
      <SealRow
        seal={sealFor(lang, view.seal, view.year)}
        title={L(`나의 ${view.year} 달력`, `Your ${view.year} calendar`)}
        sub={
          <>
            {L(`${view.yearName}의 해`, `${view.yearName} year`)}{' '}
            {/* 정미년 같은 한글 해 이름은 KO 만 — EN 은 'Fire Goat year' 로 충분하다. */}
            {lang === 'ko' ? (
              <>
                <span className={styles.cjk}>{view.yearKo}</span>{' '}
              </>
            ) : null}
            · {view.yearRangeLabel}
          </>
        }
      />
      <h1 id="yr-headline">
        {view.headline.map((p, i) =>
          p.em ? <em key={i}>{p.text}</em> : <span key={i}>{p.text}</span>
        )}
      </h1>
      <p className={styles.what}>
        {L(
          '사주는 태어난 날로 한 해를 읽는 한국의 오래된 방법이에요. 별은 서양의 출생 차트예요. 둘이 같은 몇 주에 같은 삶의 쪽에 닿는 때를 표시했어요.',
          'Saju is Korea’s old way of reading a year from your birth date. Your stars are your Western birth chart. Where both land on the same part of your life in the same weeks, we marked it.'
        )}
      </p>
      <ul className={styles.get}>
        <li>
          <b>{view.counts.stretches}</b>{' '}
          {L('구간', view.counts.stretches === 1 ? 'stretch' : 'stretches')}
        </li>
        <li>
          <b>{view.counts.days}</b> {L('표시한 날', 'marked days')}
        </li>
        {view.counts.top3 > 0 ? (
          <li>
            <b>{view.counts.top3}</b>{' '}
            {L('동그라미 칠 날', view.counts.top3 === 1 ? 'date to circle' : 'dates to circle')}
          </li>
        ) : null}
        <li>{L(`${view.readMinutes}분 읽기`, `${view.readMinutes}-min read`)}</li>
      </ul>
    </section>
  )
}
