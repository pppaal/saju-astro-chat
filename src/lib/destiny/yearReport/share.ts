/**
 * 신년 리포트 공유 — 기존 SharedResult 에 넣을 제목과 설명. 순수 함수.
 *
 * 공개 링크라 모델이 쓴 본문은 싣지 않는다 — 정규식으로 생일·나이를 지우는 방식은 모델이 쓰는
 * 표기("Mar. 12", "turned 32", "33rd birthday", 솔라 리턴 날짜…)를 다 잡지 못한다. 대신 엔진
 * 사실에서 만든 요약만 싣는다(/2027 무료 미리보기와 같은 재료):
 *  - 그 해가 입춘(2월 초)에 시작한다는 것과 세운 이름 — 입춘 시각은 싣지 않는다(산 사람의
 *    tz 시각이라 사는 지역이 드러나고, 다른 tz 에서 보는 사람에겐 틀린 시각이다)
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
      `사주에서 ${t.targetYear}년은 1월 1일이 아니라 2월 초, 봄이 시작되는 절기 입춘에 시작해요. 그 순간부터 해의 기둥이 ${pillar}(${t.pillar.name})예요.`,
      `In Saju, ${t.targetYear} starts in early February at Ipchun, the start of spring, not on Jan 1. From that moment the year pillar is ${pillar}, the ${t.pillar.name}.`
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
