// src/lib/saju/johuYongsin.ts
// 궁통보감(窮通寶鑑) 기반 조후용신 — 조회.
// 데이터 테이블(120케이스 DB)은 johuYongsinData.ts 에 분리.

import { JOHU_YONGSIN_DB } from './johuYongsinData'

export { JOHU_YONGSIN_DB } from './johuYongsinData'
export type { JohuYongsinInfo } from './johuYongsinData'
import type { JohuYongsinInfo } from './johuYongsinData'

/**
 * 궁통보감 조후용신 조회 함수
 */
export function getJohuYongsin(daymaster: string, monthBranch: string): JohuYongsinInfo | null {
  return (
    JOHU_YONGSIN_DB.find((info) => info.daymaster === daymaster && info.month === monthBranch) ||
    null
  )
}
