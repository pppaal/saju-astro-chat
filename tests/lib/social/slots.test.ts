// tests/lib/social/slots.test.ts
//
// 발행 슬롯 페이싱 — duePublishCount 는 "지금 시각까지 나가 있어야 할 수"다.
// 슬롯마다 비례 배분(올림), 놓친 슬롯은 다음 슬롯이 따라잡고, 하루 상한을
// 절대 넘지 않으며, ET 하루 경계(04 UTC)에서는 0 으로 리셋된다.

import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('@/lib/social/draftStore', () => ({
  getDrafts: vi.fn(async () => []),
  publishMarkerKey: (id: string, p: string) => `social:published:${id}:${p}`,
}))

import {
  duePublishCount,
  MAX_PUBLISH_PER_RUN,
  PLATFORM_SLOT_HOURS_UTC,
  PUBLISH_SLOT_HOURS_UTC,
} from '@/lib/social/schedule'

/** 2026-12-09(EST) 의 소셜 하루 — 12 UTC 는 당일, 01·03 UTC 는 다음 UTC 날짜. */
function at(utcHour: number, minute = 5): Date {
  const day = utcHour < 5 ? 10 : 9
  return new Date(Date.UTC(2026, 11, day, utcHour, minute))
}

describe('slot tables', () => {
  it('publish cron hours = threads slots; IG slots are a subset', () => {
    expect([...PLATFORM_SLOT_HOURS_UTC.threads]).toEqual([...PUBLISH_SLOT_HOURS_UTC])
    for (const h of PLATFORM_SLOT_HOURS_UTC.instagram) {
      expect(PUBLISH_SLOT_HOURS_UTC).toContain(h)
    }
    expect(PUBLISH_SLOT_HOURS_UTC).not.toContain(4)
    expect(PUBLISH_SLOT_HOURS_UTC).not.toContain(5)
    expect(MAX_PUBLISH_PER_RUN).toBe(3)
  })
})

describe('duePublishCount — threads (limit 8, 9 slots)', () => {
  const expected: Array<[number, number]> = [
    [12, 1],
    [13, 2],
    [15, 3],
    [17, 4],
    [19, 5],
    [21, 6],
    [23, 7],
    [1, 8],
    [3, 8],
  ]
  for (const [hour, due] of expected) {
    it(`${String(hour).padStart(2, '0')} UTC ⇒ ${due}`, () => {
      expect(duePublishCount('threads', at(hour), 8)).toBe(due)
    })
  }

  it('each slot adds at most one post at limit 8 (no bursts in normal operation)', () => {
    let prev = 0
    for (const h of PLATFORM_SLOT_HOURS_UTC.threads) {
      const due = duePublishCount('threads', at(h), 8)
      expect(due - prev).toBeLessThanOrEqual(1)
      prev = due
    }
  })

  it('catch-up: missed 13 UTC run ⇒ the 15 UTC run owes 2', () => {
    const publishedAfter12 = duePublishCount('threads', at(12), 8)
    expect(publishedAfter12).toBe(1)
    expect(duePublishCount('threads', at(15), 8) - publishedAfter12).toBe(2)
  })

  it('between slots the count stays at the last slot (hour-granular)', () => {
    expect(duePublishCount('threads', at(14, 59), 8)).toBe(2)
    expect(duePublishCount('threads', at(16, 0), 8)).toBe(3)
  })
})

describe('duePublishCount — instagram (limit 3, 3 slots)', () => {
  const expected: Array<[number, number]> = [
    [12, 0],
    [13, 0],
    [15, 1],
    [17, 1],
    [19, 2],
    [21, 2],
    [23, 3],
    [1, 3],
    [3, 3],
  ]
  for (const [hour, due] of expected) {
    it(`${String(hour).padStart(2, '0')} UTC ⇒ ${due}`, () => {
      expect(duePublishCount('instagram', at(hour), 3)).toBe(due)
    })
  }

  it('IG slots are 15 · 19 · 23 UTC (≈ 10–11am · 2–3pm · 6–7pm ET)', () => {
    expect([...PLATFORM_SLOT_HOURS_UTC.instagram]).toEqual([15, 19, 23])
  })
})

describe('duePublishCount — bounds and day boundary', () => {
  it('never exceeds the limit, for any hour and limit', () => {
    for (const p of ['threads', 'instagram'] as const) {
      for (let limit = 1; limit <= 10; limit++) {
        for (let h = 0; h < 24; h++) {
          const due = duePublishCount(p, at(h), limit)
          expect(due).toBeGreaterThanOrEqual(0)
          expect(due).toBeLessThanOrEqual(limit)
        }
      }
    }
  })

  it('04 UTC is the start of a new ET day ⇒ 0 due (also 05–11 UTC before the first slot)', () => {
    for (const h of [4, 5, 8, 9, 11]) {
      expect(duePublishCount('threads', at(h), 8)).toBe(0)
      expect(duePublishCount('instagram', at(h), 3)).toBe(0)
    }
  })

  it('reaches the full limit by the last slot of the day', () => {
    for (let limit = 1; limit <= 10; limit++) {
      expect(duePublishCount('threads', at(3), limit)).toBe(limit)
      expect(duePublishCount('instagram', at(1), limit)).toBe(limit)
    }
  })

  it('limit 0 / negative ⇒ 0', () => {
    expect(duePublishCount('threads', at(3), 0)).toBe(0)
    expect(duePublishCount('instagram', at(3), -2)).toBe(0)
  })

  describe('default limit comes from platformDailyLimit (env)', () => {
    const saved = {
      th: process.env.SOCIAL_THREADS_DAILY_LIMIT,
      ig: process.env.SOCIAL_IG_DAILY_LIMIT,
    }
    afterEach(() => {
      if (saved.th === undefined) delete process.env.SOCIAL_THREADS_DAILY_LIMIT
      else process.env.SOCIAL_THREADS_DAILY_LIMIT = saved.th
      if (saved.ig === undefined) delete process.env.SOCIAL_IG_DAILY_LIMIT
      else process.env.SOCIAL_IG_DAILY_LIMIT = saved.ig
    })

    it('unset ⇒ threads 6 / instagram 3 by the end of the day', () => {
      delete process.env.SOCIAL_THREADS_DAILY_LIMIT
      delete process.env.SOCIAL_IG_DAILY_LIMIT
      expect(duePublishCount('threads', at(3))).toBe(6)
      expect(duePublishCount('instagram', at(3))).toBe(3)
    })

    it('unset ⇒ threads 6 over 9 slots (1·2·2·3·4·4·5·6·6, 03 UTC catch-up), IG 3 one per IG slot (15·19·23, no catch-up)', () => {
      delete process.env.SOCIAL_THREADS_DAILY_LIMIT
      delete process.env.SOCIAL_IG_DAILY_LIMIT
      expect(
        [12, 13, 15, 17, 19, 21, 23, 1, 3].map((h) => duePublishCount('threads', at(h)))
      ).toEqual([1, 2, 2, 3, 4, 4, 5, 6, 6])
      expect([12, 15, 17, 19, 23].map((h) => duePublishCount('instagram', at(h)))).toEqual([
        0, 1, 1, 2, 3,
      ])
    })

    it('IG env above the owner cap still ends the day at 3', () => {
      process.env.SOCIAL_IG_DAILY_LIMIT = '9'
      expect(duePublishCount('instagram', at(3))).toBe(3)
    })

    it('the old limits stay available by env (threads 4 / IG 2 = previous spread)', () => {
      process.env.SOCIAL_THREADS_DAILY_LIMIT = '4'
      process.env.SOCIAL_IG_DAILY_LIMIT = '2'
      expect(
        [12, 13, 15, 17, 19, 21, 23, 1, 3].map((h) => duePublishCount('threads', at(h)))
      ).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 4])
      expect([12, 15, 17, 19, 23].map((h) => duePublishCount('instagram', at(h)))).toEqual([
        0, 1, 1, 2, 2,
      ])
    })

    it('env override is honoured (threads 2 ⇒ 1 by 12 UTC, 2 by 03 UTC)', () => {
      process.env.SOCIAL_THREADS_DAILY_LIMIT = '2'
      expect(duePublishCount('threads', at(12))).toBe(1)
      expect(duePublishCount('threads', at(3))).toBe(2)
    })
  })
})
