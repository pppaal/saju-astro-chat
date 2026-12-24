/**
 * Destiny Calendar Utilities
 * 운명 캘린더 유틸리티 함수
 */

// ============================================================
// 천을귀인 체크 — canonical implementation lives in lib/saju.
// ============================================================
export { isCheoneulGwiin } from '@/lib/saju/stemBranchUtils'

// ============================================================
// air를 metal로 매핑
// ============================================================
export function normalizeElement(el: string): string {
  return el === 'air' ? 'metal' : el
}
