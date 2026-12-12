/**
 * 신년 리포트 공유 — 기존 SharedResult 에 넣을 제목과 설명. 순수 함수.
 *
 * 공개 링크라 모델이 쓴 본문은 싣지 않는다 — 정규식으로 생일·나이를 지우는 방식은 모델이 쓰는
 * 표기("Mar. 12", "turned 32", "33rd birthday", 솔라 리턴 날짜…)를 다 잡지 못한다. 대신 엔진
 * 사실에서 만든 요약만 싣는다(/2027 무료 미리보기와 같은 재료):
 *  - 그 해가 시작되는 입춘 날짜·시각(보는 사람 tz — 생일이 아니다)과 세운 이름
 *  - 세운 천간 × 일간 한 줄(십성의 뜻)
 *  - 눈여겨볼 달 세 개(사주 달 경계 날짜 — 모든 사람에게 같은 날짜 — 와 그 달의 관계 뜻)
 * 생년월일·출생 시각·나이·대운 날짜·솔라 리턴·좌표·tz 이름은 어디에도 없다.
 */
import { yearReportTitle } from '@/lib/prompts/yearReportPrompt'
import type { YearReportFacts } from './facts'
import { buildYearTeaser } from './teaser'

type Lang = 'ko' | 'en'

export interface YearReportSharePayload {
  title: string
  description: string
}

/** 엔진 사실 → 공유 제목·설명. */
export function buildYearReportShare(facts: YearReportFacts, lang: Lang): YearReportSharePayload {
  const t = buildYearTeaser(facts, lang)
  const L = (ko: string, en: string) => (lang === 'ko' ? ko : en)
  const pillar = `${t.pillar.stem}${t.pillar.branch}`
  const lines = [
    L(
      `나의 ${t.targetYear}은 ${t.start.dateLabel} ${t.start.clockLabel}(현지 시각), 입춘에 시작해요 — 사주에서 새해는 1월 1일이 아니라 봄이 시작되는 절기에 바뀌어요. 그 순간부터 해의 기둥이 ${pillar}(${t.pillar.name})예요.`,
      `Your ${t.targetYear} starts ${t.start.dateLabel} at ${t.start.clockLabel} (local time), at Ipchun — in Saju the year turns at the start of spring, not on Jan 1. From that moment the year pillar is ${pillar}, the ${t.pillar.name}.`
    ),
    '',
    t.dayMasterLine,
  ]
  if (t.months.length) {
    lines.push('', L('눈여겨볼 달:', 'Months to watch:'))
    for (const m of t.months) lines.push(`• ${m.range} — ${m.line}`)
  }
  return { title: yearReportTitle(lang), description: lines.join('\n') }
}
