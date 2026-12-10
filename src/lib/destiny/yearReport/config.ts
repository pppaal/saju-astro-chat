/**
 * 신년 리포트(2027 丁未 · Fire Goat) 설정 — 대상 연도·가격·기능 플래그 한 곳.
 *
 * - 가격은 크레딧 소모량 SSOT(CREDIT_COSTS.yearReport)를 그대로 읽는다. 25 는 권장가이고
 *   오너가 아직 승인하지 않았다 — 바꾸려면 creditCosts.ts 의 그 한 줄만 고친다.
 * - 판매(/2027 미리보기, POST /api/year-report, 진입 CTA)는 YEAR_REPORT_2027 이 정확히 'on'
 *   일 때만 열린다(기본 꺼짐). 꺼져 있으면 그 페이지·API 는 404, CTA 는 렌더하지 않는다.
 * - 이미 산 리포트(/year-report · /year-report/[id] 보기·인쇄·공유)와 멈춘 시도의 환불 정리(크론·
 *   보기 페이지·어드민)는 이 플래그와 무관하다 — 판매 기간이 끝나 플래그를 꺼도 산 사람은 계속
 *   읽고, 받은 돈은 계속 정리된다. 산 적이 없는 사람에겐 그 페이지가 404 라 기능은 여전히 숨는다.
 */
import { CREDIT_COSTS } from '@/lib/config/creditCosts'

/** 리포트 대상 사주년(입춘 기준). 2027 = 丁未. */
export const YEAR_REPORT_TARGET_YEAR = 2027

/** 리포트 1회 가격(크레딧) — 오너 미승인 권장가. SSOT 는 CREDIT_COSTS.yearReport. */
export const YEAR_REPORT_PRICE_CREDITS: number = CREDIT_COSTS.yearReport

/** 기능 플래그 이름 — .env.example 과 같은 철자. */
export const YEAR_REPORT_FLAG = 'YEAR_REPORT_2027'

/**
 * 판매 플래그 — 'on'(대소문자·앞뒤 공백 무시)만 켜짐. 빈 값·'true'·'1'·오타는 모두 꺼짐.
 * 구매·미리보기만 가린다(보기·공유·환불 정리는 가리지 않는다 — 위 머리말).
 */
export function isYearReportEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return (env[YEAR_REPORT_FLAG] ?? '').trim().toLowerCase() === 'on'
}

/**
 * 리포트 분량 — 프롬프트와 구매 버튼 문구가 같은 숫자를 읽는다(EN 단어 · KO 공백 제외 글자).
 * v2(계절 네 장 + 주요 날짜 + 다섯 영역, 필드마다 글자 상한)는 v1 보다 짧고 촘촘하다 —
 * 필드 상한(reportSchema.REPORT_LIMITS)을 다 채우면 약 2,100단어라 이 띠가 그 안에 든다.
 */
export const YEAR_REPORT_LENGTH = {
  en: { min: 1300, max: 1600, unit: 'words' },
  ko: { min: 3300, max: 4000, unit: 'chars' },
} as const

/** '1,300–1,600' / '3,300~4,000' — 숫자만(단위는 호출자가 붙인다). */
export function yearReportLengthLabel(lang: 'ko' | 'en'): string {
  const L = YEAR_REPORT_LENGTH[lang]
  const f = (n: number) => n.toLocaleString('en-US')
  return lang === 'ko' ? `${f(L.min)}~${f(L.max)}` : `${f(L.min)}–${f(L.max)}`
}
