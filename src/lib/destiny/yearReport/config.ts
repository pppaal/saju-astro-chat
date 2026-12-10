/**
 * 신년 리포트(2027 丁未 · Fire Goat) 설정 — 대상 연도·가격·기능 플래그 한 곳.
 *
 * - 가격은 크레딧 소모량 SSOT(CREDIT_COSTS.yearReport)를 그대로 읽는다. 25 는 권장가이고
 *   오너가 아직 승인하지 않았다 — 바꾸려면 creditCosts.ts 의 그 한 줄만 고친다.
 * - 기능 전체(/2027 · /year-report/[id] 페이지, /api/year-report 라우트, 진입 CTA)는
 *   YEAR_REPORT_2027 이 정확히 'on' 일 때만 켜진다(기본 꺼짐). 꺼져 있으면 페이지·API 는 404,
 *   CTA 는 렌더하지 않는다.
 */
import { CREDIT_COSTS } from '@/lib/config/creditCosts'

/** 리포트 대상 사주년(입춘 기준). 2027 = 丁未. */
export const YEAR_REPORT_TARGET_YEAR = 2027

/** 리포트 1회 가격(크레딧) — 오너 미승인 권장가. SSOT 는 CREDIT_COSTS.yearReport. */
export const YEAR_REPORT_PRICE_CREDITS: number = CREDIT_COSTS.yearReport

/** 기능 플래그 이름 — .env.example 과 같은 철자. */
export const YEAR_REPORT_FLAG = 'YEAR_REPORT_2027'

/** 기능 플래그 — 'on'(대소문자·앞뒤 공백 무시)만 켜짐. 빈 값·'true'·'1'·오타는 모두 꺼짐. */
export function isYearReportEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return (env[YEAR_REPORT_FLAG] ?? '').trim().toLowerCase() === 'on'
}
