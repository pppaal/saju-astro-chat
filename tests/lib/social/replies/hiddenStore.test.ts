/**
 * hiddenStore — 자동 숨김 락·카운터·어드민 목록 (인메모리 Redis).
 * 핀: 댓글당 한 번(SET NX) · Redis 불가 = null(호출자는 숨기지 않음) · 목록 중복 없음·최신 200
 * (하루 상한보다 넉넉히) · 댓글당 기록(30일) — 목록에서 밀려나도 찾고 해제 기록 · 마스킹 발췌만 저장.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { FakeRedis } from '../agent/fakeRedis'
import { MAX_AUTO_HIDE_DAILY_LIMIT } from '@/lib/social/replies/autoHide'

const h = vi.hoisted(() => ({ ref: null as null | { up: boolean } }))
vi.mock('@/lib/cache/redis-cache', async () => {
  const m = await import('../agent/fakeRedis')
  const f = m.newFakeRedis()
  h.ref = f
  return m.createFakeRedisModule(f)
})
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import {
  HIDDEN_LIST_KEY,
  HIDDEN_LIST_MAX,
  HIDE_LOCK_TTL_SECONDS,
  addHiddenComment,
  bumpHideCounter,
  claimHide,
  getHiddenComment,
  hiddenRecordKey,
  hideCountKey,
  hideLockKey,
  listHiddenComments,
  markCommentUnhidden,
  readHideCount,
  readHideLock,
  releaseHide,
  setHideLockValue,
  type HiddenComment,
} from '@/lib/social/replies/hiddenStore'

const R = () => h.ref as unknown as FakeRedis

const entry = (id: string, at: string, over: Partial<HiddenComment> = {}): HiddenComment => ({
  platform: 'threads',
  commentId: id,
  postExternalId: 'T1',
  rule: 'handle_solicit',
  excerpt: 'DM @x for a reading',
  at,
  ...over,
})

beforeEach(() => {
  const f = R()
  f.up = true
  f.failWrites.clear()
  f.store.clear()
  f.ttls.clear()
  f.log.length = 0
})

describe('hide lock', () => {
  it('one claim per comment (30 days); release lets the next run try again', async () => {
    expect(await claimHide('threads', 'c1')).toBe(true)
    expect(await claimHide('threads', 'c1')).toBe(false)
    expect(R().ttls.get(hideLockKey('threads', 'c1'))).toBe(HIDE_LOCK_TTL_SECONDS)
    expect(await claimHide('instagram', 'c1')).toBe(true) // 플랫폼별
    await releaseHide('threads', 'c1')
    expect(await claimHide('threads', 'c1')).toBe(true)
    await setHideLockValue('threads', 'c1', 'unhidden')
    expect(R().store.get(hideLockKey('threads', 'c1'))).toBe('unhidden')
    expect(await claimHide('threads', 'c1')).toBe(false)
  })

  it('readHideLock reads the lock value (unknown or missing ⇒ null)', async () => {
    expect(await readHideLock('threads', 'c1')).toBeNull()
    await setHideLockValue('threads', 'c1', 'hidden')
    expect(await readHideLock('threads', 'c1')).toBe('hidden')
    await setHideLockValue('threads', 'c1', 'shadow')
    expect(await readHideLock('threads', 'c1')).toBe('shadow')
    R().store.set(hideLockKey('threads', 'c2'), 'weird')
    expect(await readHideLock('threads', 'c2')).toBeNull()
  })

  it('Redis down ⇒ null (never hide without a confirmed lock)', async () => {
    R().up = false
    expect(await claimHide('threads', 'c1')).toBeNull()
    expect(await bumpHideCounter('2026-12-09')).toBeNull()
    expect(await readHideCount('2026-12-09')).toBe(0)
  })

  it('daily counter is per ET day', async () => {
    expect(await bumpHideCounter('2026-12-09')).toBe(1)
    expect(await bumpHideCounter('2026-12-09')).toBe(2)
    expect(await bumpHideCounter('2026-12-10')).toBe(1)
    expect(await readHideCount('2026-12-09')).toBe(2)
    expect(R().store.has(hideCountKey('2026-12-09'))).toBe(true)
  })
})

describe('hidden list', () => {
  it('the list holds at least two days at the max daily cap', () => {
    expect(HIDDEN_LIST_MAX).toBe(200)
    expect(HIDDEN_LIST_MAX).toBeGreaterThanOrEqual(2 * MAX_AUTO_HIDE_DAILY_LIMIT)
  })

  it('newest first, one entry per comment, capped at HIDDEN_LIST_MAX', async () => {
    for (let i = 0; i < HIDDEN_LIST_MAX + 5; i++) {
      const at = new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString()
      expect(await addHiddenComment(entry(`c${i}`, at))).toBe(true)
    }
    await addHiddenComment(entry('c3', '2026-12-09T00:00:00.000Z', { rule: 'messenger' }))
    const list = await listHiddenComments()
    expect(list).toHaveLength(HIDDEN_LIST_MAX)
    expect(list[0]).toMatchObject({ commentId: 'c3', rule: 'messenger' })
    expect(list.filter((x) => x.commentId === 'c3')).toHaveLength(1)
    expect(await listHiddenComments(2)).toHaveLength(2)
  })

  it('records the admin unhide on the entry', async () => {
    await addHiddenComment(entry('c1', '2026-12-09T15:00:00.000Z'))
    expect(
      await markCommentUnhidden('threads', 'c1', 'admin@example.com', '2026-12-09T16:00:00.000Z')
    ).toBe(true)
    expect(await getHiddenComment('threads', 'c1')).toMatchObject({
      unhiddenAt: '2026-12-09T16:00:00.000Z',
      unhiddenBy: 'admin@example.com',
    })
    expect(await getHiddenComment('instagram', 'c1')).toBeNull()
    expect(await markCommentUnhidden('threads', 'nope', 'a', 'b')).toBe(false)
  })

  it('drops malformed rows when reading', async () => {
    R().store.set(HIDDEN_LIST_KEY, [
      { platform: 'x', commentId: 'a' },
      entry('ok', '2026-12-09T15:00:00.000Z'),
      'junk',
    ])
    expect((await listHiddenComments()).map((x) => x.commentId)).toEqual(['ok'])
  })

  it('a busy list lock ⇒ not listed (false), no throw — the per-comment record is still written', async () => {
    R().store.set('social:reply:lock:hidden', 'other')
    expect(await addHiddenComment(entry('c1', '2026-12-09T15:00:00.000Z'))).toBe(false)
    expect(await listHiddenComments()).toEqual([])
    expect(await getHiddenComment('threads', 'c1')).toMatchObject({ commentId: 'c1' })
  })

  it('an entry pushed off the list is still found (and unhide is recorded) via its record', async () => {
    await addHiddenComment(entry('old', '2026-12-01T00:00:00.000Z'))
    for (let i = 0; i < HIDDEN_LIST_MAX; i++) {
      const at = new Date(Date.UTC(2026, 11, 5, 0, i)).toISOString()
      await addHiddenComment(entry(`n${i}`, at))
    }
    expect((await listHiddenComments()).some((x) => x.commentId === 'old')).toBe(false)
    expect(await getHiddenComment('threads', 'old')).toMatchObject({ commentId: 'old' })
    expect(R().ttls.get(hiddenRecordKey('threads', 'old'))).toBe(HIDE_LOCK_TTL_SECONDS)
    expect(
      await markCommentUnhidden('threads', 'old', 'admin@example.com', '2026-12-09T16:00:00.000Z')
    ).toBe(true)
    expect(await getHiddenComment('threads', 'old')).toMatchObject({
      unhiddenAt: '2026-12-09T16:00:00.000Z',
      unhiddenBy: 'admin@example.com',
    })
  })

  it('keeps the shadow flag', async () => {
    await addHiddenComment(entry('s1', '2026-12-09T15:00:00.000Z', { shadow: true }))
    expect((await listHiddenComments())[0]).toMatchObject({ commentId: 's1', shadow: true })
    expect(await getHiddenComment('threads', 's1')).toMatchObject({ shadow: true })
  })
})
