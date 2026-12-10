/**
 * 신년 리포트(2027 丁未 · Fire Goat) 설정 — 대상 연도·가격·기능 플래그 한 곳.
 *
 * - 가격은 크레딧 소모량 SSOT(CREDIT_COSTS.yearReport)를 그대로 읽는다. 25 는 권장가이고
 *   오너가 아직 승인하지 않았다 — 바꾸려면 creditCosts.ts 의 그 한 줄만 고친다.
 * - 기능 전체는 YEAR_REPORT_ENABLED 가 정확히 'true' 일 때만 켜진다(기본 꺼짐). 아직 과금
 *   경로·라우트·화면은 없다 — 이 플래그가 그것들을 지킬 문이다.
 */
import { CREDIT_COSTS } from '@/lib/config/creditCosts'

/** 리포트 대상 사주년(입춘 기준). 2027 = 丁未. */
export const YEAR_REPORT_TARGET_YEAR = 2027

/** 리포트 1회 가격(크레딧) — 오너 미승인 권장가. SSOT 는 CREDIT_COSTS.yearReport. */
export const YEAR_REPORT_PRICE_CREDITS: number = CREDIT_COSTS.yearReport

/** 기능 플래그 — 'true' 만 켜짐. 빈 값·'1'·'on'·오타는 모두 꺼짐(안전한 기본값). */
export function isYearReportEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return (env.YEAR_REPORT_ENABLED ?? '').trim() === 'true'
}
