/**
 * 비로그인으로 고른 카드 자리를 로그인 왕복 동안 URL 에 싣는 도우미(FX-01).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  PENDING_PICKS_MARKER_KEY,
  PENDING_PICKS_MARKER_TTL_MS,
  PICK_DECK_SIZE,
  PICKS_PARAM,
  buildPicksReturnUrl,
  clearPendingPicksMarker,
  hasPendingPicksMarker,
  parsePicksParam,
  rememberPendingPicks,
  serializePicks,
  stripPicksFromUrl,
} from '@/lib/tarot/pendingPicks'

describe('parsePicksParam', () => {
  it('accepts exactly cardCount distinct in-range picks, in pick order', () => {
    expect(parsePicksParam('4,17,31', 3)).toEqual([4, 17, 31])
    expect(parsePicksParam('31,0,17', 3)).toEqual([31, 0, 17])
    expect(parsePicksParam(String(PICK_DECK_SIZE - 1), 1)).toEqual([PICK_DECK_SIZE - 1])
  })

  it.each([
    ['', 3],
    [null, 3],
    ['4,17', 3], // 장수 부족
    ['4,17,31,2', 3], // 장수 초과
    ['4,4,31', 3], // 중복
    [`4,17,${PICK_DECK_SIZE}`, 3], // 범위 밖
    ['4,-1,31', 3],
    ['4,1.5,31', 3],
    ['4,abc,31', 3],
    ['4, 17,31', 3],
    ['004,17,31', 3],
    ['4,17,31', 0],
  ])('rejects %j for a %i-card spread', (raw, count) => {
    expect(parsePicksParam(raw as string | null, count as number)).toBeNull()
  })
})

describe('buildPicksReturnUrl', () => {
  it('keeps the question, adds picks + deck, drops one-shot markers', () => {
    const url = buildPicksReturnUrl(
      '/tarot/general-insight/past-present-future',
      'question=What%20should%20I%20focus%20on%3F&autostart=1&restoreKey=abc',
      [4, 17, 31],
      'celestial'
    )
    const parsed = new URL(url, 'https://example.test')
    expect(parsed.pathname).toBe('/tarot/general-insight/past-present-future')
    expect(parsed.searchParams.get('question')).toBe('What should I focus on?')
    expect(parsed.searchParams.get(PICKS_PARAM)).toBe('4,17,31')
    expect(parsed.searchParams.get('deck')).toBe('celestial')
    expect(parsed.searchParams.has('autostart')).toBe(false)
    expect(parsed.searchParams.has('restoreKey')).toBe(false)
    // 돌아왔을 때 그대로 다시 읽힌다.
    expect(parsePicksParam(parsed.searchParams.get(PICKS_PARAM), 3)).toEqual([4, 17, 31])
  })

  it('replaces stale picks instead of appending', () => {
    const url = buildPicksReturnUrl('/t', 'picks=1,2,3&deck=old', [7, 8, 9], 'noir')
    expect(url).toBe('/t?picks=7%2C8%2C9&deck=noir')
  })
})

describe('stripPicksFromUrl / serializePicks', () => {
  it('removes only the picks param', () => {
    expect(stripPicksFromUrl('/t', 'question=q&picks=1%2C2%2C3&deck=celestial')).toBe(
      '/t?question=q&deck=celestial'
    )
    expect(stripPicksFromUrl('/t', 'picks=1,2,3')).toBe('/t')
    expect(serializePicks([3, 1, 2])).toBe('3,1,2')
  })
})

// 로그인 사용자의 자동 이어 뽑기(→ 해석 = 크레딧 차감)는 이 탭이 직접 가입 안내까지 온 자리일
// 때만 — 남이 보낸 ?picks= 링크로는 열리지 않는다.
describe('pending picks marker (this tab only)', () => {
  const path = '/tarot/general-insight/past-present-future'
  const now = 1_800_000_000_000

  beforeEach(() => {
    window.sessionStorage.clear()
  })

  it('matches only the same path and the same picks in the same order', () => {
    rememberPendingPicks(path, [25, 24, 23], now)
    expect(hasPendingPicksMarker(path, [25, 24, 23], now)).toBe(true)
    expect(hasPendingPicksMarker(path, [23, 24, 25], now)).toBe(false)
    expect(hasPendingPicksMarker(path, [1, 2, 3], now)).toBe(false)
    expect(hasPendingPicksMarker('/tarot/love/past-present-future', [25, 24, 23], now)).toBe(false)
  })

  it('expires after the TTL and ignores a clock far in the future', () => {
    rememberPendingPicks(path, [1, 2, 3], now)
    expect(hasPendingPicksMarker(path, [1, 2, 3], now + PENDING_PICKS_MARKER_TTL_MS)).toBe(true)
    expect(hasPendingPicksMarker(path, [1, 2, 3], now + PENDING_PICKS_MARKER_TTL_MS + 1)).toBe(
      false
    )
    rememberPendingPicks(path, [1, 2, 3], now + 10 * 60_000)
    expect(hasPendingPicksMarker(path, [1, 2, 3], now)).toBe(false)
  })

  it('is cleared, and a newer pick replaces the older one', () => {
    rememberPendingPicks(path, [1, 2, 3], now)
    rememberPendingPicks(path, [4, 5, 6], now)
    expect(hasPendingPicksMarker(path, [1, 2, 3], now)).toBe(false)
    expect(hasPendingPicksMarker(path, [4, 5, 6], now)).toBe(true)
    clearPendingPicksMarker()
    expect(window.sessionStorage.getItem(PENDING_PICKS_MARKER_KEY)).toBeNull()
    expect(hasPendingPicksMarker(path, [4, 5, 6], now)).toBe(false)
  })

  it('treats a forged or broken value as no marker', () => {
    window.sessionStorage.setItem(PENDING_PICKS_MARKER_KEY, 'not json')
    expect(hasPendingPicksMarker(path, [1, 2, 3], now)).toBe(false)
    window.sessionStorage.setItem(
      PENDING_PICKS_MARKER_KEY,
      JSON.stringify({ v: `${path}|1,2,3`, at: 'yesterday' })
    )
    expect(hasPendingPicksMarker(path, [1, 2, 3], now)).toBe(false)
  })

  it('never throws when storage is blocked (private mode) — just no marker', () => {
    const store = window.sessionStorage
    const getSpy = vi.spyOn(store, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    const setSpy = vi.spyOn(store, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    const removeSpy = vi.spyOn(store, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(() => rememberPendingPicks(path, [1, 2, 3], now)).not.toThrow()
    expect(hasPendingPicksMarker(path, [1, 2, 3], now)).toBe(false)
    expect(() => clearPendingPicksMarker()).not.toThrow()
    getSpy.mockRestore()
    setSpy.mockRestore()
    removeSpy.mockRestore()

    // 저장소 접근 자체가 막힌 경우(window.sessionStorage 접근이 throw).
    const accessor = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(() => rememberPendingPicks(path, [1, 2, 3], now)).not.toThrow()
    expect(hasPendingPicksMarker(path, [1, 2, 3], now)).toBe(false)
    expect(() => clearPendingPicksMarker()).not.toThrow()
    accessor.mockRestore()
  })
})
