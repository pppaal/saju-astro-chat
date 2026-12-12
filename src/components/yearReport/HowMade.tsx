/* 만든 방법 — 엔진이 날짜와 이유를, 글은 AI 도움으로. 예언 · 전문 조언이 아님. */

import type { ViewLang } from '@/lib/destiny/yearReport/calendarViewTypes'
import { pick } from './ui'
import styles from './yearCalendar.module.css'

export default function HowMade({
  lang,
  tzName,
  year,
  preview,
}: {
  lang: ViewLang
  tzName: string
  year: number
  preview?: boolean
}) {
  const L = (ko: string, en: string) => pick(lang, ko, en)
  return (
    <section className={styles.made} aria-labelledby="yr-made">
      <p id="yr-made" className={styles.kicker}>
        {preview
          ? L('이렇게 만들어요', 'How this works')
          : L('이렇게 만들었어요', 'How this was made')}
      </p>
      <p>
        {preview
          ? L(
              `날짜와 이유는 DestinyPal 계산 엔진에서 와요. 엔진은 사주와 출생 차트를 언제나 같은 방식으로 읽어요. 글은 그 결과로 AI 도움을 받아 써요. 한 해에 대어 볼 무늬이지 예언이 아니에요. 모든 시각은 ${tzName} 기준이에요.`,
              `The dates and reasons come from DestinyPal’s calculation engine, which reads your saju and your birth chart the same way every time. The wording is written with AI help from those results. It’s a pattern to hold against your year, not a prediction. All times are ${tzName}.`
            )
          : L(
              `날짜와 이유는 DestinyPal 계산 엔진에서 왔어요. 엔진은 사주와 출생 차트를 언제나 같은 방식으로 읽어요. 글은 그 결과로 AI 도움을 받아 썼어요. 모든 시각은 ${tzName} 기준이에요.`,
              `The dates and reasons come from DestinyPal’s calculation engine, which reads your saju and your birth chart the same way every time. The wording was written with AI help from those results. All times are ${tzName}.`
            )}
      </p>
      {preview ? null : (
        <p>
          {L(
            '한 해에 대어 볼 무늬이지 예언이 아니에요. 건강 · 돈 · 법에 관한 조언도 아니에요.',
            'This is a pattern to hold against your year, not a prediction, and not health, money or legal advice.'
          )}
        </p>
      )}
      <p className={styles.foot}>
        {L(`DestinyPal · 나의 ${year} 달력`, `DestinyPal · Your ${year} calendar`)}
      </p>
    </section>
  )
}
