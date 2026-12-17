/**
 * 비로그인으로 고른 카드 자리를 로그인 왕복 동안 URL 에 싣는 도우미(FX-01).
 */
import { describe, it, expect } from 'vitest'
import {
  PICK_DECK_SIZE,
  PICKS_PARAM,
  buildPicksReturnUrl,
  parsePicksParam,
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
