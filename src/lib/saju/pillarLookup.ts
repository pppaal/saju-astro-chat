// src/lib/saju/pillarLookup.ts
// 60갑자 표(pillar-lookup/constants.ts)로 공망을 찾는다.

import { BRANCH_ORDER, SIXTY_PILLARS } from './pillar-lookup'

export { STEM_KOREAN, BRANCH_KOREAN, SIXTY_PILLARS } from './pillar-lookup'

/**
 * 공망(空亡) 계산
 * 특정 갑자의 공망 지지 2개 반환
 */
export function getGongmang(pillar: string): [string, string] | null {
  const index = SIXTY_PILLARS.indexOf(pillar)
  if (index === -1) {
    return null
  }

  // 10개 단위로 순환 (갑자~계유, 갑술~계미, ...)
  const groupStart = Math.floor(index / 10) * 10
  const usedBranches = SIXTY_PILLARS.slice(groupStart, groupStart + 10).map((p) => p[1])

  // 사용되지 않은 지지 2개가 공망
  const gongmang = BRANCH_ORDER.filter((b) => !usedBranches.includes(b))
  return [gongmang[0], gongmang[1]]
}
