/**
 * 일시정지 스위치 (pause.ts) — LLM 없이 동작하는 "멈춰". Redis 는 인메모리 가짜.
 * scope 우선순위('all' + 개별, 늦게 끝나는 쪽), until 만료, clearPause('all') 은 다섯 키,
 * 읽지 못함 → 게시·답글 정지 / 초안 진행, 깨진 값 → 정지, until 범위, forfeit max·읽기 오류 0.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

const fake = vi.hoisted(() => ({
  readable: true,
  writable: true,
  throwOnRead: false,
  store: new Map<string, unknown>(),
  ttls: new Map<string, number>(),
}))

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGetManyResult: vi.fn(async (keys: string[]) => {
    if (fake.throwOnRead) throw new Error('boom')
    if (!fake.readable) return { hit: false, data: null }
    return { hit: true, data: keys.map((k) => (fake.store.has(k) ? fake.store.get(k) : null)) }
  }),
  cacheSetResult: vi.fn(async (key: string, value: unknown, ttl: number) => {
    if (!fake.writable) return { ok: false }
    fake.store.set(key, value)
    fake.ttls.set(key, ttl)
    return { ok: true }
  }),
  cacheDel: vi.fn(async (key: string) => {
    if (!fake.writable) return false
    fake.store.delete(key)
    return true
  }),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { cacheDel } from '@/lib/cache/redis-cache'
import {
  PAUSE_SCOPES,
  clearPause,
  effectivePause,
  forfeitKey,
  isPaused,
  pauseKey,
  readForfeit,
  readPauseState,
  readPauseStateView,
  recordForfeitUnits,
  setPause,
} from '@/lib/social/pause'

const NOW = new Date('2026-12-09T17:00:00Z')
const inMin = (m: number) => new Date(NOW.getTime() + m * 60_000).toISOString()

function base(scope: (typeof PAUSE_SCOPES)[number], until: string | null) {
  return { scope, until, reason: 'r', setBy: 'admin@example.com', via: 'button' as const }
}

beforeEach(() => {
  fake.readable = true
  fake.writable = true
  fake.throwOnRead = false
  fake.store.clear()
  fake.ttls.clear()
  vi.clearAllMocks()
})

describe('setPause', () => {
  it('stores the flag with TTL = until − now + 60 s', async () => {
    const r = await setPause(base('threads', inMin(120)), NOW)
    expect(r.ok).toBe(true)
    expect(fake.store.get(pauseKey('threads'))).toMatchObject({
      scope: 'threads',
      until: inMin(120),
      setAt: NOW.toISOString(),
    })
    expect(fake.ttls.get(pauseKey('threads'))).toBe(120 * 60 + 60)
  })

  it('until null = until resumed (365 day TTL)', async () => {
    await setPause(base('all', null), NOW)
    expect(fake.ttls.get(pauseKey('all'))).toBe(365 * 86400)
  })

  it('until bounds: more than 1 minute and at most 14 days ahead', async () => {
    expect((await setPause(base('threads', inMin(1)), NOW)).error).toBe('invalid_until')
    expect((await setPause(base('threads', inMin(-5)), NOW)).error).toBe('invalid_until')
    expect((await setPause(base('threads', 'tomorrow'), NOW)).error).toBe('invalid_until')
    expect((await setPause(base('threads', inMin(14 * 1440 + 1)), NOW)).error).toBe('invalid_until')
    expect((await setPause(base('threads', inMin(14 * 1440)), NOW)).ok).toBe(true)
    expect((await setPause(base('threads', inMin(2)), NOW)).ok).toBe(true)
  })

  it('rejects an unknown scope and reports a write failure', async () => {
    expect(
      (await setPause({ ...base('threads', null), scope: 'youtube' as never }, NOW)).error
    ).toBe('invalid_scope')
    fake.writable = false
    expect((await setPause(base('threads', null), NOW)).error).toBe('write_failed')
  })

  it('trims and caps the reason at 200 chars', async () => {
    const r = await setPause({ ...base('replies', null), reason: `  ${'x'.repeat(300)}  ` }, NOW)
    expect(r.flag?.reason).toHaveLength(200)
  })
})

describe('isPaused / effectivePause', () => {
  it('no flags → nothing paused', async () => {
    for (const t of ['threads', 'instagram', 'replies', 'drafts'] as const) {
      expect(await isPaused(t, NOW)).toEqual({ paused: false, by: null, until: null })
    }
  })

  it('an own flag pauses only that target', async () => {
    await setPause(base('instagram', inMin(60)), NOW)
    expect(await isPaused('instagram', NOW)).toEqual({
      paused: true,
      by: 'instagram',
      until: inMin(60),
      since: NOW.toISOString(),
    })
    expect((await isPaused('threads', NOW)).paused).toBe(false)
  })

  it("'all' pauses posting and replies (not drafts); with both, the later end wins", async () => {
    await setPause(base('all', inMin(30)), NOW)
    for (const t of ['threads', 'instagram', 'replies'] as const) {
      expect(await isPaused(t, NOW)).toEqual({
        paused: true,
        by: 'all',
        until: inMin(30),
        since: NOW.toISOString(),
      })
    }
    // 초안 생성은 바깥으로 나가지 않고 하루 한 창에만 돌아서 전체 정지에 묶이지 않는다.
    expect(await isPaused('drafts', NOW)).toEqual({ paused: false, by: null, until: null })
    await setPause(base('threads', inMin(90)), NOW)
    expect(await isPaused('threads', NOW)).toMatchObject({
      paused: true,
      by: 'threads',
      until: inMin(90),
    })
    await setPause(base('instagram', null), NOW)
    expect(await isPaused('instagram', NOW)).toMatchObject({
      paused: true,
      by: 'instagram',
      until: null,
    })
  })

  it('since is the earliest start among the active own and all flags', async () => {
    await setPause(base('all', inMin(60)), NOW)
    const later = new Date(NOW.getTime() + 10 * 60_000)
    await setPause(base('threads', inMin(90)), later)
    expect((await isPaused('threads', later)).since).toBe(NOW.toISOString())
    expect((await isPaused('drafts', later)).since).toBeUndefined()
  })

  it('an expired flag counts as absent', async () => {
    await setPause(base('threads', inMin(5)), NOW)
    const later = new Date(NOW.getTime() + 6 * 60_000)
    expect((await isPaused('threads', later)).paused).toBe(false)
    const state = await readPauseState(later)
    expect(state).toEqual({ readable: true, flags: {} })
  })

  it('unreadable → threads/instagram/replies paused (by unknown), drafts not', async () => {
    fake.readable = false
    expect(await isPaused('threads', NOW)).toEqual({ paused: true, by: 'unknown', until: null })
    expect((await isPaused('instagram', NOW)).paused).toBe(true)
    expect((await isPaused('replies', NOW)).paused).toBe(true)
    expect(await isPaused('drafts', NOW)).toEqual({ paused: false, by: 'unknown', until: null })
  })

  it('a thrown read is unreadable too', async () => {
    fake.throwOnRead = true
    expect((await isPaused('threads', NOW)).paused).toBe(true)
    expect((await isPaused('drafts', NOW)).paused).toBe(false)
  })

  it('a malformed flag value → paused with no end (fail closed)', async () => {
    fake.store.set(pauseKey('replies'), '{not json')
    expect(await isPaused('replies', NOW)).toEqual({ paused: true, by: 'replies', until: null })
    fake.store.set(pauseKey('threads'), { scope: 'instagram', until: null })
    expect((await isPaused('threads', NOW)).paused).toBe(true)
    fake.store.set(pauseKey('drafts'), { scope: 'drafts', until: 'garbage' })
    expect((await isPaused('drafts', NOW)).paused).toBe(true)
  })

  it('a JSON string flag (as Upstash may return) is parsed', async () => {
    fake.store.set(
      pauseKey('threads'),
      JSON.stringify({ ...base('threads', inMin(10)), setAt: NOW.toISOString() })
    )
    expect(await isPaused('threads', NOW)).toEqual({
      paused: true,
      by: 'threads',
      until: inMin(10),
      since: NOW.toISOString(),
    })
  })

  it('reads all five flags in one mget', async () => {
    const { cacheGetManyResult } = await import('@/lib/cache/redis-cache')
    await readPauseState(NOW)
    expect(cacheGetManyResult).toHaveBeenCalledTimes(1)
    expect(vi.mocked(cacheGetManyResult).mock.calls[0][0]).toEqual(PAUSE_SCOPES.map(pauseKey))
  })

  it('effectivePause on an unreadable state', () => {
    expect(effectivePause({ readable: false }, 'replies').paused).toBe(true)
    expect(effectivePause({ readable: false }, 'drafts').paused).toBe(false)
  })
})

describe('clearPause', () => {
  it("'all' clears all five keys (resume everything)", async () => {
    for (const s of PAUSE_SCOPES) await setPause(base(s, null), NOW)
    const r = await clearPause('all')
    expect(r).toEqual({ ok: true, cleared: [...PAUSE_SCOPES] })
    expect(cacheDel).toHaveBeenCalledTimes(5)
    for (const s of PAUSE_SCOPES) expect(fake.store.has(pauseKey(s))).toBe(false)
  })

  it('a single scope clears only its key', async () => {
    await setPause(base('all', null), NOW)
    await setPause(base('threads', null), NOW)
    expect(await clearPause('threads')).toEqual({ ok: true, cleared: ['threads'] })
    expect(fake.store.has(pauseKey('all'))).toBe(true)
    // 'all' 이 남아 있으니 threads 는 여전히 정지.
    expect((await isPaused('threads', NOW)).by).toBe('all')
  })

  it('a delete failure reports ok:false', async () => {
    fake.writable = false
    expect((await clearPause('replies')).ok).toBe(false)
    expect((await clearPause('nope' as never)).ok).toBe(false)
  })
})

describe('readPauseStateView', () => {
  it('lists flags and the effective state per target', async () => {
    await setPause(base('replies', inMin(60)), NOW)
    const v = await readPauseStateView(NOW)
    expect(v.readable).toBe(true)
    expect(Object.keys(v.flags)).toEqual(['replies'])
    expect(v.effective.replies.paused).toBe(true)
    expect(v.effective.threads.paused).toBe(false)
  })

  it('unreadable view has no flags and the fail-mode effective state', async () => {
    fake.readable = false
    const v = await readPauseStateView(NOW)
    expect(v).toMatchObject({ readable: false, flags: {} })
    expect(v.effective.instagram).toEqual({ paused: true, by: 'unknown', until: null })
    expect(v.effective.drafts.paused).toBe(false)
  })
})

describe('forfeit', () => {
  it('records a union of slot units (overlaps count once), TTL 3 days', async () => {
    expect(await recordForfeitUnits('threads', '2026-12-09', [2, 3])).toBe(2)
    expect(await readForfeit('threads', '2026-12-09')).toBe(2)
    expect(await recordForfeitUnits('threads', '2026-12-09', [3])).toBe(2)
    expect(await recordForfeitUnits('threads', '2026-12-09', [3, 4, 5])).toBe(4)
    expect(await readForfeit('threads', '2026-12-09')).toBe(4)
    expect(fake.store.get(forfeitKey('threads', '2026-12-09'))).toEqual({ units: [2, 3, 4, 5] })
    expect(fake.ttls.get(forfeitKey('threads', '2026-12-09'))).toBe(3 * 86400)
    expect(await readForfeit('instagram', '2026-12-09')).toBe(0)
  })

  it('invalid units are not written; a legacy integer n reads as units 1..n', async () => {
    await recordForfeitUnits('instagram', '2026-12-09', [0, -3, 1.5])
    expect(fake.store.has(forfeitKey('instagram', '2026-12-09'))).toBe(false)
    fake.store.set(forfeitKey('threads', '2026-12-09'), 2)
    expect(await readForfeit('threads', '2026-12-09')).toBe(2)
    expect(await recordForfeitUnits('threads', '2026-12-09', [2, 3])).toBe(3)
  })

  it('a read error → 0 (catch-up stays bounded by the per-run cap)', async () => {
    fake.store.set(forfeitKey('threads', '2026-12-09'), 3)
    fake.readable = false
    expect(await readForfeit('threads', '2026-12-09')).toBe(0)
    fake.readable = true
    fake.throwOnRead = true
    expect(await readForfeit('threads', '2026-12-09')).toBe(0)
  })

  it('a string count (as Upstash may return) is read', async () => {
    fake.store.set(forfeitKey('threads', '2026-12-09'), '5')
    expect(await readForfeit('threads', '2026-12-09')).toBe(5)
  })
})

describe('setPause keepLonger (agent pauses never shorten a stop)', () => {
  it('keeps an indefinite button stop and reports the previous flag', async () => {
    await setPause(base('all', null), NOW)
    const r = await setPause(
      { scope: 'all', until: inMin(2), reason: 'a bit', setBy: 'agent', via: 'agent' },
      NOW,
      { keepLonger: true }
    )
    expect(r).toMatchObject({ ok: true, keptExisting: true })
    expect(r.previous).toMatchObject({ scope: 'all', until: null, via: 'button' })
    const later = new Date(NOW.getTime() + 3 * 60_000)
    expect((await isPaused('threads', later)).paused).toBe(true)
    expect((await readPauseState(later)).flags?.all?.via).toBe('button')
  })

  it('keeps a later end; extends an earlier one and keeps its button origin', async () => {
    await setPause(base('threads', inMin(120)), NOW)
    const kept = await setPause(
      { scope: 'threads', until: inMin(30), reason: '', setBy: 'agent', via: 'agent' },
      NOW,
      { keepLonger: true }
    )
    expect(kept.keptExisting).toBe(true)
    expect((await isPaused('threads', NOW)).until).toBe(inMin(120))

    const longer = await setPause(
      { scope: 'threads', until: inMin(240), reason: '', setBy: 'agent', via: 'agent' },
      NOW,
      { keepLonger: true }
    )
    expect(longer.keptExisting).toBeFalsy()
    expect(longer.flag).toMatchObject({ until: inMin(240), via: 'agent', origin: 'button' })
    expect(longer.previous).toMatchObject({ until: inMin(120), via: 'button' })
  })

  it('a new agent pause has origin agent; unreadable state refuses a timed agent pause', async () => {
    const r = await setPause(
      { scope: 'replies', until: inMin(30), reason: '', setBy: 'agent', via: 'agent' },
      NOW,
      { keepLonger: true }
    )
    expect(r.flag).toMatchObject({ via: 'agent', origin: 'agent' })
    expect(r.previous).toBeNull()
    fake.readable = false
    const blocked = await setPause(
      { scope: 'threads', until: inMin(30), reason: '', setBy: 'agent', via: 'agent' },
      NOW,
      { keepLonger: true }
    )
    expect(blocked).toMatchObject({ ok: false, error: 'state_unreadable' })
  })

  it('the button (no keepLonger) may shorten or replace any flag', async () => {
    await setPause(base('all', null), NOW)
    const r = await setPause(base('all', inMin(5)), NOW)
    expect(r.ok).toBe(true)
    expect(r.flag?.until).toBe(inMin(5))
    expect(r.previous).toMatchObject({ until: null })
  })
})
