/**
 * 데일리 타로 연속 뽑기(스트릭) 로직 — 재방문 습관 루프.
 *
 * 커버: 첫 뽑기=1 / 어제 뽑았으면 +1 / 하루라도 건너뛰면 1 리셋 /
 *       같은 날 재호출 멱등 / localStorage 막히면 0. 월·연 경계 prevDay.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { bumpStreakForToday, prevDay, STREAK_KEY } from '@/lib/tarot/dailyStreak'

function mockLocalStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (k: string) => (store.has(k) ? (store.get(k) as string) : null),
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { localStorage: unknown }).localStorage = mockLocalStorage()
})

describe('prevDay — 하루 전(월·연 경계)', () => {
  it('일반/월경계/연경계', () => {
    expect(prevDay('2026-07-06')).toBe('2026-07-05')
    expect(prevDay('2026-07-01')).toBe('2026-06-30')
    expect(prevDay('2026-01-01')).toBe('2025-12-31')
  })
})

describe('bumpStreakForToday', () => {
  it('첫 뽑기는 1', () => {
    expect(bumpStreakForToday('2026-07-06')).toBe(1)
  })

  it('어제 뽑았으면 +1', () => {
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: '2026-07-05', count: 3 }))
    expect(bumpStreakForToday('2026-07-06')).toBe(4)
  })

  it('하루라도 건너뛰면 1로 리셋', () => {
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: '2026-07-03', count: 9 }))
    expect(bumpStreakForToday('2026-07-06')).toBe(1)
  })

  it('같은 날 재호출은 멱등(카운트 유지)', () => {
    expect(bumpStreakForToday('2026-07-06')).toBe(1)
    expect(bumpStreakForToday('2026-07-06')).toBe(1)
    const saved = JSON.parse(localStorage.getItem(STREAK_KEY) as string)
    expect(saved.count).toBe(1)
    expect(saved.lastDate).toBe('2026-07-06')
  })

  it('localStorage 가 던지면 0(스트릭 미표시)', () => {
    ;(globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {},
    }
    expect(bumpStreakForToday('2026-07-06')).toBe(0)
  })
})

// 카드의 날짜가 한국 날짜에서 보는 사람의 날짜로 바뀌었다 — 이어 온 날수가 끊기면 안 된다.
describe('날짜선 — 끊기지 않는다', () => {
  /** 그 순간의 시계 — offset 은 getTimezoneOffset(분, 뉴욕 겨울 300 · 서울 -540). */
  const at = (iso: string, offset: number) =>
    Object.assign(new Date(iso), { getTimezoneOffset: () => offset }) as Date
  const NY = 300
  const LA = 480
  const SEOUL = -540

  it('한국 날짜로 적힌 예전 기록: 같은 날은 그대로, 다음 날 +1', () => {
    // 뉴욕 23일 저녁에 본 기록이 예전엔 24일(한국)로 적혔다.
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: '2026-12-24', count: 5 }))
    expect(bumpStreakForToday('2026-12-23', at('2026-12-24T01:00:00Z', NY))).toBe(5)
    expect(bumpStreakForToday('2026-12-24', at('2026-12-25T01:00:00Z', NY))).toBe(6)
  })

  it('한국 날짜로 적힌 예전 기록: 하루를 건너뛰면 여전히 1', () => {
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: '2026-12-24', count: 5 }))
    expect(bumpStreakForToday('2026-12-26', at('2026-12-27T01:00:00Z', NY))).toBe(1)
  })

  it('미국 → 한국: 날짜가 이틀 뛰어도 출발지에선 다음 날이라 이어진다', () => {
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: '2026-12-22', count: 4 }))
    expect(bumpStreakForToday('2026-12-23', at('2026-12-24T04:00:00Z', LA))).toBe(5)
    // LA 23일 밤 8시 → 서울 25일 오전 8시(LA 24일 오후 3시).
    expect(bumpStreakForToday('2026-12-25', at('2026-12-24T23:00:00Z', SEOUL))).toBe(6)
  })

  it('한 곳에 머문 사람이 하루를 거르면 끊긴다', () => {
    bumpStreakForToday('2026-12-23', at('2026-12-23T16:00:00Z', NY))
    expect(bumpStreakForToday('2026-12-25', at('2026-12-25T05:10:00Z', NY))).toBe(1)
  })

  it('깨진 기록은 1 부터 다시 센다', () => {
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: 'x', count: 9, offset: 300 }))
    expect(bumpStreakForToday('2026-12-23', at('2026-12-23T16:00:00Z', NY))).toBe(1)
  })
})
