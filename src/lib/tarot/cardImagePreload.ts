// 뽑힌 카드 앞면만 미리 받는다(FX-06).
//
// /tarot 첫 화면이 78장 앞면(애니메이션 webp, 합계 ~73MB)을 전부 프리페치하던 것을 없앴다.
// 대신 리딩 API 가 실제로 뽑은 카드(보통 1~3장, 많아야 10장)만, 결과 화면으로 넘어가기 전
// 짧은 연출 시간(약 1초) 동안 받아 두어 카드 뒤집기 애니메이션이 빈 칸 없이 이어지게 한다.
// 클라이언트 전용(브라우저 Image) — 서버·테스트 환경에선 아무 것도 하지 않는다.

import { cardPicture, DEFAULT_LOOK, type CardLook } from './cardPicture'
import { getCardImagePath } from './tarot.types'

/** 같은 앞면을 두 번 받지 않도록 세션 동안 기억(브라우저 HTTP 캐시와 별개로 요청 자체를 줄임). */
const requested = new Set<string>()

export function preloadDrawnCardImages(
  cards: ReadonlyArray<{ card: { id: number } }>,
  look: CardLook = DEFAULT_LOOK
): string[] {
  if (typeof window === 'undefined' || typeof window.Image !== 'function') return []
  const started: string[] = []
  for (const { card } of cards) {
    const ink = look === 'ink' ? cardPicture(card.id, 'large', look) : null
    const src = ink?.src ?? getCardImagePath(card.id)
    if (requested.has(src)) continue
    requested.add(src)
    const img = new window.Image()
    img.decoding = 'async'
    img.src = src
    started.push(src)
  }
  return started
}

/** 테스트 전용 — 기억해 둔 요청 목록을 비운다. */
export function __resetCardImagePreloadForTests(): void {
  requested.clear()
}
