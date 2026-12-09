/**
 * 에이전트 대화 저장소 (agent/store.ts) — 인메모리 Redis.
 * 읽기 = mget(L1 우회), rev 검사 쓰기, 실행 락(cacheSetNx 330초), 중지 플래그, 목록 인덱스,
 * 크기 상한.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { resetFakeRedis, type FakeRedis } from './fakeRedis'

const fake = vi.hoisted(() => ({ ref: null as null | FakeRedis }))

vi.mock('@/lib/cache/redis-cache', async () => {
  const m = await import('./fakeRedis')
  fake.ref = m.newFakeRedis()
  return m.createFakeRedisModule(fake.ref)
})
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import {
  CONV_INDEX_KEY,
  CONV_INDEX_LOCK_KEY,
  CONV_LOCK_TTL_SECONDS,
  INDEX_MAX,
  SIZE_LIMITS,
  acquireConversationLock,
  clearStopFlag,
  convKey,
  convLockKey,
  exceedsHardCap,
  exceedsSoftCap,
  isConversationId,
  isConversationLocked,
  listConversations,
  loadConversation,
  newConversation,
  newConversationId,
  readStopFlag,
  releaseConversationLock,
  saveConversation,
  setStopFlag,
  stopKey,
  upsertConversationIndex,
} from '@/lib/social/agent/store'

const R = () => fake.ref!
const NOW = new Date('2026-12-09T17:00:00Z')

beforeEach(() => {
  resetFakeRedis(R())
})

describe('ids', () => {
  it('c_ + 16 hex', () => {
    const id = newConversationId()
    expect(isConversationId(id)).toBe(true)
    expect(isConversationId('c_123')).toBe(false)
    expect(isConversationId('../etc')).toBe(false)
    expect(isConversationId(null)).toBe(false)
  })
})

describe('load / save', () => {
  it('a new conversation saves at rev 0 → 1 and loads back', async () => {
    const conv = newConversation({ createdBy: 'a@x.com', promptHash: 'h', now: NOW })
    expect(await saveConversation(conv, NOW)).toBe('ok')
    expect(conv.rev).toBe(1)
    const r = await loadConversation(conv.id)
    expect(r).toEqual({ ok: true, conv: { ...conv } })
    expect(R().ttls.get(convKey(conv.id))).toBe(30 * 86400)
  })

  it('reads go through mget (no L1)', async () => {
    const conv = newConversation({ createdBy: 'a', promptHash: 'h' })
    await loadConversation(conv.id)
    expect(R().log).toContain(`mget:${convKey(conv.id)}`)
  })

  it('a stale rev is refused and nothing is written', async () => {
    const conv = newConversation({ createdBy: 'a', promptHash: 'h' })
    await saveConversation(conv, NOW)
    const stale = { ...conv, rev: 0, title: 'stale' }
    expect(await saveConversation(stale, NOW)).toBe('rev_mismatch')
    const r = await loadConversation(conv.id)
    expect(r.ok && r.conv?.title).toBe('')
  })

  it('a new document must not overwrite an existing one', async () => {
    const id = newConversationId()
    const a = newConversation({ createdBy: 'a', promptHash: 'h', id })
    await saveConversation(a, NOW)
    const b = newConversation({ createdBy: 'b', promptHash: 'h', id })
    expect(await saveConversation(b, NOW)).toBe('rev_mismatch')
  })

  it('a corrupt stored document blocks writes (rev -1)', async () => {
    const conv = newConversation({ createdBy: 'a', promptHash: 'h' })
    R().store.set(convKey(conv.id), '{broken')
    expect(await saveConversation(conv, NOW)).toBe('rev_mismatch')
    const r = await loadConversation(conv.id)
    expect(r).toEqual({ ok: true, conv: null })
  })

  it('Redis unavailable: load says so, save fails', async () => {
    const conv = newConversation({ createdBy: 'a', promptHash: 'h' })
    R().up = false
    expect(await loadConversation(conv.id)).toEqual({ ok: false, reason: 'redis_unavailable' })
    expect(await saveConversation(conv, NOW)).toBe('write_failed')
    expect(conv.rev).toBe(0)
  })

  it('a failed write leaves rev unchanged', async () => {
    const conv = newConversation({ createdBy: 'a', promptHash: 'h' })
    R().failWrites.add(convKey(conv.id))
    expect(await saveConversation(conv, NOW)).toBe('write_failed')
    expect(conv.rev).toBe(0)
  })

  it('an invalid id loads as missing without touching Redis', async () => {
    expect(await loadConversation('nope')).toEqual({ ok: true, conv: null })
    expect(R().log).toEqual([])
  })

  it('messages round-trip byte-identical (thinking signature, unknown blocks)', async () => {
    const conv = newConversation({ createdBy: 'a', promptHash: 'h' })
    conv.messages.push(
      { role: 'user', content: [{ type: 'text', text: '오늘 상태 알려줘' }] },
      {
        role: 'assistant',
        content: [
          { type: 'thinking', thinking: 'hmm', signature: 'EqQBCkYIARgCKkD/+==' },
          { type: 'fallback', from: { model: 'a' }, to: { model: 'b' } },
          { type: 'brand_new_block', x: [1, { y: 'z' }] },
          { type: 'text', text: '확인할게요' },
        ],
      }
    )
    await saveConversation(conv, NOW)
    const r = await loadConversation(conv.id)
    expect(r.ok && JSON.stringify(r.conv?.messages)).toBe(JSON.stringify(conv.messages))
  })
})

describe('conversation lock', () => {
  it('only one holder at a time, 330 s TTL, released explicitly', async () => {
    const id = newConversationId()
    expect(await acquireConversationLock(id, 'run-1')).toBe(true)
    expect(R().ttls.get(convLockKey(id))).toBe(CONV_LOCK_TTL_SECONDS)
    expect(CONV_LOCK_TTL_SECONDS).toBeGreaterThan(300)
    expect(await acquireConversationLock(id, 'run-2')).toBe(false)
    expect(await isConversationLocked(id)).toBe(true)
    await releaseConversationLock(id)
    expect(await isConversationLocked(id)).toBe(false)
    expect(await acquireConversationLock(id, 'run-2')).toBe(true)
  })

  it('Redis unknown → null (callers treat it as unavailable)', async () => {
    R().up = false
    const id = newConversationId()
    expect(await acquireConversationLock(id, 'r')).toBeNull()
    expect(await isConversationLocked(id)).toBeNull()
  })
})

describe('stop flag', () => {
  it('set / read / clear; unreadable → false', async () => {
    const id = newConversationId()
    expect(await readStopFlag(id)).toBe(false)
    expect(await setStopFlag(id)).toBe(true)
    expect(R().ttls.get(stopKey(id))).toBe(330)
    expect(await readStopFlag(id)).toBe(true)
    await clearStopFlag(id)
    expect(await readStopFlag(id)).toBe(false)
    await setStopFlag(id)
    R().up = false
    expect(await readStopFlag(id)).toBe(false)
    expect(await setStopFlag(id)).toBe(false)
  })
})

describe('index', () => {
  it('upserts newest first, de-duplicates, caps at 30, releases its lock', async () => {
    const convs = Array.from({ length: INDEX_MAX + 3 }, (_, i) => {
      const c = newConversation({ createdBy: 'a', promptHash: 'h' })
      c.updatedAt = new Date(NOW.getTime() + i * 1000).toISOString()
      return c
    })
    for (const c of convs) expect(await upsertConversationIndex(c)).toBe(true)
    // 첫 대화를 다시 갱신 → 맨 앞으로, 중복 없음
    convs[3].updatedAt = new Date(NOW.getTime() + 999_000).toISOString()
    convs[3].title = 'updated'
    await upsertConversationIndex(convs[3])
    const list = await listConversations()
    expect(list).toHaveLength(INDEX_MAX)
    expect(list[0]).toMatchObject({ id: convs[3].id, title: 'updated' })
    expect(new Set(list.map((s) => s.id)).size).toBe(INDEX_MAX)
    expect(R().store.has(CONV_INDEX_LOCK_KEY)).toBe(false)
  })

  it('skips the write when the index lock stays busy', async () => {
    R().store.set(CONV_INDEX_LOCK_KEY, 'other')
    const c = newConversation({ createdBy: 'a', promptHash: 'h' })
    expect(await upsertConversationIndex(c)).toBe(false)
    expect(R().store.has(CONV_INDEX_KEY)).toBe(false)
  })

  it('a garbage index reads as empty', async () => {
    R().store.set(CONV_INDEX_KEY, '{nope')
    expect(await listConversations()).toEqual([])
    R().store.set(CONV_INDEX_KEY, [{ id: 'bad' }, null])
    expect(await listConversations()).toEqual([])
  })
})

describe('size caps', () => {
  it('soft cap: turns, last input tokens, messages bytes', () => {
    const c = newConversation({ createdBy: 'a', promptHash: 'h' })
    expect(exceedsSoftCap(c)).toBe(false)
    c.totals.turns = SIZE_LIMITS.turns
    expect(exceedsSoftCap(c)).toBe(true)
    c.totals.turns = 0
    c.lastUsage = { inputTotal: SIZE_LIMITS.inputTokens + 1, output: 0 }
    expect(exceedsSoftCap(c)).toBe(true)
    c.lastUsage = null
    c.messages.push({ role: 'user', content: 'x'.repeat(SIZE_LIMITS.messagesBytes) })
    expect(exceedsSoftCap(c)).toBe(true)
  })

  it('hard cap: the whole document over 900 KB', () => {
    const c = newConversation({ createdBy: 'a', promptHash: 'h' })
    expect(exceedsHardCap(c)).toBe(false)
    c.messages.push({ role: 'user', content: '가'.repeat(310_000) }) // 3 bytes each
    expect(exceedsHardCap(c)).toBe(true)
  })
})
