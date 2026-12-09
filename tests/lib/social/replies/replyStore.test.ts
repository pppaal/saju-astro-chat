/**
 * replyStore — 키 형식, 작성자 해시, 일 통계, 플래그 목록(최신 50·중복 제거·락),
 * 플랫폼 중단 로그 하루 1회. redis-cache 는 인메모리 가짜.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

const h = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  state: { getManyError: false, lockBusy: false },
}))

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheSetNx: vi.fn(async (k: string, v: string) => {
    if (h.state.lockBusy && k === 'social:reply:lock:flagged') return false
    if (h.store.has(k)) return false
    h.store.set(k, v)
    return true
  }),
  cacheSet: vi.fn(async (k: string, v: unknown) => {
    h.store.set(k, v)
    return true
  }),
  cacheGet: vi.fn(async (k: string) => (h.store.has(k) ? h.store.get(k) : null)),
  cacheDel: vi.fn(async (k: string) => h.store.delete(k) || true),
  cacheIncr: vi.fn(async (k: string) => {
    const n = Number(h.store.get(k) ?? 0) + 1
    h.store.set(k, n)
    return n
  }),
  cacheMGetNumbers: vi.fn(async (keys: string[]) => keys.map((k) => Number(h.store.get(k) ?? 0))),
  cacheGetManyResult: vi.fn(async (keys: string[]) =>
    h.state.getManyError
      ? { hit: false, data: null, error: new Error('x') }
      : { hit: true, data: keys.map((k) => (h.store.has(k) ? h.store.get(k) : null)) }
  ),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import {
  FLAGGED_LIST_KEY,
  addFlaggedComment,
  bumpReplyCounter,
  firstErrorToday,
  getReplyStats,
  hashAuthor,
  listFlaggedComments,
  readHandledState,
  replyClaimKey,
  replyCounterKey,
  replyErrLogKey,
  replyTextKey,
  replyUserKey,
  type FlaggedComment,
} from '@/lib/social/replies/replyStore'

function entry(i: number, over: Partial<FlaggedComment> = {}): FlaggedComment {
  return {
    platform: 'threads',
    commentId: `c${i}`,
    postExternalId: 'T1',
    category: 'crisis',
    excerpt: 'masked',
    at: new Date(Date.UTC(2026, 11, 9, 0, i)).toISOString(),
    ...over,
  }
}

beforeEach(() => {
  h.store.clear()
  h.state.getManyError = false
  h.state.lockBusy = false
})

describe('keys', () => {
  it('match the SPEC namespace', () => {
    expect(replyClaimKey('threads', '123')).toBe('social:reply:claim:threads:123')
    expect(replyCounterKey('count', '2026-12-09')).toBe('social:reply:count:2026-12-09')
    expect(replyCounterKey('llm', '2026-12-09')).toBe('social:reply:llm:2026-12-09')
    expect(replyErrLogKey('instagram', '2026-12-09')).toBe(
      'social:reply:errlog:instagram:2026-12-09'
    )
  })

  it('user key hashes the lower-cased author (no name in the key)', () => {
    const k = replyUserKey('instagram', 'I1', 'Ann.Smith')
    expect(k).toBe(`social:reply:user:instagram:I1:${hashAuthor('ann.smith')}`)
    expect(k).not.toMatch(/ann/i)
    expect(hashAuthor('Ann')).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('readHandledState', () => {
  it('reports claim / user presence, the pending text, and null on read error', async () => {
    h.store.set('a', 'done:1')
    expect(await readHandledState('a', 'b')).toEqual({
      claimed: true,
      userReplied: false,
      pendingText: null,
    })
    h.store.set('t', { text: 'thanks for this', category: 'praise' })
    h.store.set('t2', { text: 42 })
    expect(await readHandledState('x', 'b', 't')).toEqual({
      claimed: false,
      userReplied: false,
      pendingText: { text: 'thanks for this', category: 'praise' },
    })
    expect((await readHandledState('x', 'b', 't2'))?.pendingText).toBeNull()
    h.state.getManyError = true
    expect(await readHandledState('a', 'b')).toBeNull()
  })

  it('text key lives in the reply namespace', () => {
    expect(replyTextKey('instagram', '9')).toBe('social:reply:text:instagram:9')
  })
})

describe('stats', () => {
  it('reads the four day counters', async () => {
    await bumpReplyCounter('count', '2026-12-09')
    await bumpReplyCounter('count', '2026-12-09')
    await bumpReplyCounter('skipped', '2026-12-09')
    await bumpReplyCounter('llm', '2026-12-09')
    await bumpReplyCounter('count', '2026-12-08')
    expect(await getReplyStats('2026-12-09')).toEqual({
      dayKey: '2026-12-09',
      replied: 2,
      skipped: 1,
      flaggedSensitive: 0,
      llmCalls: 1,
    })
  })
})

describe('flagged list', () => {
  it('keeps the newest 50, newest first, one entry per comment', async () => {
    for (let i = 0; i < 55; i++) await addFlaggedComment(entry(i))
    await addFlaggedComment(entry(54, { category: 'health' })) // 같은 댓글 → 교체
    const list = await listFlaggedComments()
    expect(list).toHaveLength(50)
    expect(list[0]).toMatchObject({ commentId: 'c54', category: 'health' })
    expect(list.at(-1)?.commentId).toBe('c5')
    expect(new Set(list.map((f) => f.commentId)).size).toBe(50)
    expect(await listFlaggedComments(3)).toHaveLength(3)
    expect(h.store.has('social:reply:lock:flagged')).toBe(false)
  })

  it('drops malformed stored entries', async () => {
    h.store.set(FLAGGED_LIST_KEY, [
      entry(1),
      { nope: true },
      'x',
      entry(2, { platform: 'youtube' as never }),
    ])
    expect((await listFlaggedComments()).map((f) => f.commentId)).toEqual(['c1'])
  })

  it('does not write when the list lock stays busy', async () => {
    h.state.lockBusy = true
    expect(await addFlaggedComment(entry(1))).toBe(false)
    expect(h.store.has(FLAGGED_LIST_KEY)).toBe(false)
  })
})

describe('firstErrorToday', () => {
  it('true once per platform per day', async () => {
    expect(await firstErrorToday('threads', '2026-12-09', 'permission')).toBe(true)
    expect(await firstErrorToday('threads', '2026-12-09', 'permission')).toBe(false)
    expect(await firstErrorToday('instagram', '2026-12-09', 'permission')).toBe(true)
    expect(await firstErrorToday('threads', '2026-12-10', 'permission')).toBe(true)
  })
})
