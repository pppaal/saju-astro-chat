/**
 * 신년 리포트(2027 丁未 · Fire Goat) 설정 — 대상 연도·가격·기능 플래그 한 곳.
 *
 * - 가격은 크레딧 소모량 SSOT(CREDIT_COSTS.yearReport)를 그대로 읽는다. 25 는 오너가 승인한
 *   가격이다 — 바꾸려면 creditCosts.ts 의 그 한 줄만 고친다.
 * - 판매(/2027 미리보기, POST /api/year-report, 진입 CTA)는 기본으로 열려 있다(오너 출시 승인).
 *   YEAR_REPORT_2027 이 'off' · '0' · 'false' 일 때만 닫힌다(킬 스위치) — 그러면 그 페이지·API 는
 *   404, CTA 는 렌더하지 않는다.
 * - 이미 산 리포트(/year-report · /year-report/[id] 보기·인쇄·공유)와 멈춘 시도의 환불 정리(크론·
 *   보기 페이지·어드민)는 이 플래그와 무관하다 — 판매 기간이 끝나 플래그를 꺼도 산 사람은 계속
 *   읽고, 받은 돈은 계속 정리된다. 산 적이 없는 사람에겐 그 페이지가 404 라 기능은 여전히 숨는다.
 */
import { CREDIT_COSTS } from '@/lib/config/creditCosts'

/** 리포트 대상 사주년(입춘 기준). 2027 = 丁未. */
export const YEAR_REPORT_TARGET_YEAR = 2027

/** 리포트 1회 가격(크레딧) — 오너 승인. SSOT 는 CREDIT_COSTS.yearReport. */
export const YEAR_REPORT_PRICE_CREDITS: number = CREDIT_COSTS.yearReport

/** 기능 플래그 이름 — .env.example 과 같은 철자. */
export const YEAR_REPORT_FLAG = 'YEAR_REPORT_2027'

/** 판매를 닫는 값(킬 스위치) — 대소문자·앞뒤 공백 무시. */
const YEAR_REPORT_OFF_VALUES = new Set(['off', '0', 'false'])

/**
 * 판매 플래그 — 기본 켜짐. 'off' · '0' · 'false'(대소문자·앞뒤 공백 무시)만 꺼짐(킬 스위치).
 * 구매·미리보기만 가린다(보기·공유·환불 정리는 가리지 않는다 — 위 머리말).
 */
export function isYearReportEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return !YEAR_REPORT_OFF_VALUES.has((env[YEAR_REPORT_FLAG] ?? '').trim().toLowerCase())
}

/**
 * 리포트 분량 — v3 "Your 2027 Calendar" 의 본문 길(머리 한 줄 · 세 문장 · 서명 · 구간 카드 · your call ·
 * 동그라미 칠 날 · 맺음) 상한. 프롬프트 · 검사(validate.YEAR_CALENDAR_MAIN_CAP) · 구매 버튼 문구가 같은
 * 숫자를 읽는다(EN 단어 · KO 공백 제외 글자). 달마다 한 줄 · why 는 이 밖이다.
 */
export const YEAR_REPORT_LENGTH = {
  en: { max: 400, unit: 'words' },
  ko: { max: 1100, unit: 'chars' },
} as const

/** '400' / '1,100' — 숫자만(단위는 호출자가 붙인다). */
export function yearReportLengthLabel(lang: 'ko' | 'en'): string {
  return YEAR_REPORT_LENGTH[lang].max.toLocaleString('en-US')
}
