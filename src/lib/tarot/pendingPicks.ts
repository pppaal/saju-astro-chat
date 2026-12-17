// src/lib/tarot/pendingPicks.ts
//
// 비로그인 방문자가 고른 카드 자리(FX-01). 카드 3장을 다 고른 뒤에야 로그인이 필요하다는 걸
// 알게 되므로, 로그인 왕복 동안 고른 자리를 URL(?picks=)에 실어 두고 돌아오면 같은 자리로
// 리딩을 이어 간다. 실제 카드는 서버(/api/tarot)가 뽑는다 — 여기 담기는 건 부채꼴로 펼친
// 뒷면 PICK_DECK_SIZE 장 중 '몇 번째 장을 골랐는지'뿐이라 개인정보도, 결과도 아니다.
// 클라이언트 번들 안전(순수 함수·상수만).

/** 카드 고르기 화면(CardPickingScreen)에 펼쳐 놓는 뒷면 장수. */
export const PICK_DECK_SIZE = 40

/** 고른 자리를 싣는 쿼리 이름 — 예: ?picks=4,17,31 */
export const PICKS_PARAM = 'picks'

/**
 * ?picks= 값을 검증해 고른 순서대로 돌려준다. 스프레드 장수와 정확히 같고, 0..PICK_DECK_SIZE-1
 * 범위의 서로 다른 정수일 때만 받는다. 조금이라도 어긋나면 null(→ 처음부터 다시 고르기).
 */
export function parsePicksParam(
  raw: string | null | undefined,
  cardCount: number
): number[] | null {
  if (!raw || !Number.isInteger(cardCount) || cardCount <= 0) return null
  const parts = raw.split(',')
  if (parts.length !== cardCount) return null
  const picks: number[] = []
  for (const part of parts) {
    if (!/^\d{1,2}$/.test(part)) return null
    const n = Number(part)
    if (n >= PICK_DECK_SIZE || picks.includes(n)) return null
    picks.push(n)
  }
  return picks
}

export function serializePicks(picks: readonly number[]): string {
  return picks.join(',')
}

/**
 * 로그인 뒤 돌아올 주소. 지금 쿼리(질문 등)는 그대로 두고 고른 자리(picks)와 덱(deck — 있으면
 * 덱 고르기 화면을 건너뛰고 바로 카드 화면으로 온다)을 심는다. 1회성 마커(autostart ·
 * restoreKey)는 뺀다 — 돌아와서 다른 흐름이 끼어들지 않게.
 */
export function buildPicksReturnUrl(
  basePath: string,
  search: string,
  picks: readonly number[],
  deck: string
): string {
  const params = new URLSearchParams(search)
  params.set(PICKS_PARAM, serializePicks(picks))
  if (deck) params.set('deck', deck)
  params.delete('autostart')
  params.delete('restoreKey')
  const query = params.toString()
  return query ? `${basePath}?${query}` : basePath
}

/** 쿼리에서 picks 만 뺀 주소 — 리딩이 시작되면(또는 다시 고르면) 지운다. */
export function stripPicksFromUrl(basePath: string, search: string): string {
  const params = new URLSearchParams(search)
  params.delete(PICKS_PARAM)
  const query = params.toString()
  return query ? `${basePath}?${query}` : basePath
}
