import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// redis-cache 를 메모리 가짜로 — store = Redis, l1 = 인스턴스 로컬(낡을 수 있음).
const store = new Map<string, unknown>()
const l1 = new Map<string, unknown>()
let redisAvailable = true
let mgetError = false
/** 쓰기 실패 횟수(남은 만큼 실패하고 그 뒤로는 써진다). */
let writeFailures = 0
let setNxImpl: ((key: string) => boolean | null) | null = null
const ops: string[] = []

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn(async (key: string) => {
    if (l1.has(key)) return structuredClone(l1.get(key))
    return redisAvailable && store.has(key) ? structuredClone(store.get(key)) : null
  }),
  cacheSet: vi.fn(async (key: string, value: unknown) => {
    ops.push(`set:${key}`)
    l1.set(key, structuredClone(value))
    if (!redisAvailable) return false
    if (writeFailures > 0) {
      writeFailures -= 1
      return false
    }
    store.set(key, structuredClone(value))
    return true
  }),
  cacheDel: vi.fn(async (key: string) => {
    ops.push(`del:${key}`)
    l1.delete(key)
    store.delete(key)
    return true
  }),
  cacheSetNx: vi.fn(async (key: string, value: string) => {
    ops.push(`setnx:${key}`)
    if (setNxImpl) return setNxImpl(key)
    if (!redisAvailable) return null
    if (store.has(key)) return false
    store.set(key, value)
    return true
  }),
  cacheGetManyResult: vi.fn(async (keys: string[]) => {
    if (mgetError) return { hit: false, data: null, error: new Error('boom') }
    if (!redisAvailable) return { hit: false, data: null }
    return {
      hit: true,
      data: keys.map((k) => (store.has(k) ? structuredClone(store.get(k)) : null)),
    }
  }),
}))
const warn = vi.fn()
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: (...a: unknown[]) => warn(...a), error: vi.fn(), debug: vi.fn() },
}))

import {
  appendDrafts,
  getDrafts,
  getDraftsOrNull,
  listDraftDatesOrNull,
  mutateDrafts,
  publishMarkerKey,
  publishedDraftIds,
  regenerateDrafts,
  replaceSlotDraft,
  saveDrafts,
  tryUpdateDraft,
  updateDraft,
} from '@/lib/social/draftStore'
import type { SocialPostDraft } from '@/lib/social/types'

const DATE = '2026-12-09'
const KEY = `social:drafts:${DATE}`
const LOCK = `social:lock:drafts:${DATE}`

function draft(id: string, over: Partial<SocialPostDraft> = {}): SocialPostDraft {
  return {
    id,
    date: DATE,
    locale: 'en',
    category: 'saju',
    cardName: 'c',
    cardImage: '/api/social/card?x=1',
    isReversed: false,
    hook: 'h',
    variants: [
      { platform: 'instagram', caption: 'ig', hashtags: [] },
      { platform: 'threads', caption: 'th', hashtags: [] },
    ],
    status: 'pending',
    createdAt: '',
    updatedAt: '',
    ...over,
  }
}

beforeEach(() => {
  store.clear()
  l1.clear()
  ops.length = 0
  redisAvailable = true
  mgetError = false
  writeFailures = 0
  setNxImpl = null
  warn.mockClear()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('mutateDrafts', () => {
  it('takes the date lock, re-reads Redis (not a stale L1), writes, then releases', async () => {
    store.set(KEY, [draft('fresh')])
    l1.set(KEY, [draft('stale')]) // 다른 인스턴스가 쓴 뒤의 낡은 L1
    let seen: string[] = []
    const saved = await mutateDrafts(DATE, (drafts) => {
      seen = drafts.map((d) => d.id)
      return [...drafts, draft('new', { category: 'tarot' })]
    })
    expect(seen).toEqual(['fresh'])
    expect(saved!.map((d) => d.id)).toEqual(['fresh', 'new'])
    expect((store.get(KEY) as SocialPostDraft[]).map((d) => d.id)).toEqual(['fresh', 'new'])
    expect(ops[0]).toBe(`setnx:${LOCK}`)
    expect(ops).toContain(`set:${KEY}`)
    expect(ops[ops.length - 1]).toBe(`del:${LOCK}`)
    expect(store.has(LOCK)).toBe(false)
  })

  it('waits for a held lock and proceeds once it is released', async () => {
    let tries = 0
    setNxImpl = () => {
      tries += 1
      return tries >= 3
    }
    vi.useFakeTimers()
    const p = mutateDrafts(DATE, () => [draft('a')])
    await vi.advanceTimersByTimeAsync(1000)
    const saved = await p
    expect(tries).toBe(3)
    expect(saved!.map((d) => d.id)).toEqual(['a'])
  })

  it('gives up without writing when the lock stays busy (10 tries)', async () => {
    let tries = 0
    setNxImpl = () => {
      tries += 1
      return false
    }
    const mutator = vi.fn(() => [draft('a')])
    vi.useFakeTimers()
    const p = mutateDrafts(DATE, mutator)
    await vi.advanceTimersByTimeAsync(5000)
    expect(await p).toBeNull()
    expect(tries).toBe(10)
    expect(mutator).not.toHaveBeenCalled()
    expect(store.has(KEY)).toBe(false)
    // 남의 락은 지우지 않는다
    expect(ops.filter((o) => o.startsWith('del:'))).toHaveLength(0)
  })

  it('unconfirmed lock (no Redis) ⇒ single-writer fallback with a warning', async () => {
    redisAvailable = false
    const saved = await mutateDrafts(DATE, () => [draft('a')])
    expect(saved!.map((d) => d.id)).toEqual(['a'])
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('single-writer fallback'),
      expect.anything()
    )
    // 같은 인스턴스는 L1 로 일관되게 읽는다
    expect((await getDrafts(DATE)).map((d) => d.id)).toEqual(['a'])
  })

  it('never writes on top of an unknown state (fresh read error)', async () => {
    store.set(KEY, [draft('keep')])
    mgetError = true
    const mutator = vi.fn(() => [])
    expect(await mutateDrafts(DATE, mutator)).toBeNull()
    expect(mutator).not.toHaveBeenCalled()
    expect((store.get(KEY) as SocialPostDraft[]).map((d) => d.id)).toEqual(['keep'])
    expect(store.has(LOCK)).toBe(false)
  })

  it('Redis did not take the write ⇒ null, not a success', async () => {
    store.set(KEY, [draft('a')])
    writeFailures = 1
    expect(await mutateDrafts(DATE, (d) => [...d, draft('b', { angle: 'B' })])).toBeNull()
    expect((store.get(KEY) as SocialPostDraft[]).map((d) => d.id)).toEqual(['a'])
    expect(store.has(LOCK)).toBe(false)
  })

  it('mutator null ⇒ no write, lock released', async () => {
    store.set(KEY, [draft('a')])
    expect(await mutateDrafts(DATE, () => null)).toBeNull()
    expect(ops).not.toContain(`set:${KEY}`)
    expect(store.has(LOCK)).toBe(false)
  })
})

describe('appendDrafts', () => {
  it('adds only missing slots and never replaces an existing slot', async () => {
    // 구버전(angle 없음) 초안 = A 슬롯
    store.set(KEY, [draft('legacy', { category: 'saju' })])
    const out = await appendDrafts(DATE, [
      draft('sajuA', { category: 'saju', angle: 'A' }),
      draft('sajuB', { category: 'saju', angle: 'B' }),
      draft('sajuB2', { category: 'saju', angle: 'B' }),
      draft('tarotA', { category: 'tarot', angle: 'A' }),
    ])
    expect(out.map((d) => d.id)).toEqual(['legacy', 'sajuB', 'tarotA'])
    expect((store.get(KEY) as SocialPostDraft[]).map((d) => d.id)).toEqual([
      'legacy',
      'sajuB',
      'tarotA',
    ])
  })

  it('returns the current drafts unchanged when every slot exists', async () => {
    store.set(KEY, [draft('a', { angle: 'A' })])
    const out = await appendDrafts(DATE, [draft('b', { angle: 'A' })])
    expect(out.map((d) => d.id)).toEqual(['a'])
    expect(ops).not.toContain(`set:${KEY}`)
  })

  it('a concurrent append for the same slot keeps the first one', async () => {
    const [x, y] = await Promise.all([
      appendDrafts(DATE, [draft('x', { angle: 'B' })]),
      appendDrafts(DATE, [draft('y', { angle: 'B' })]),
    ])
    const final = store.get(KEY) as SocialPostDraft[]
    expect(final).toHaveLength(1)
    expect([x[0].id, y[0].id]).toEqual([final[0].id, final[0].id])
  })
})

describe('updateDraft', () => {
  it('applies the patch through the lock and returns the updated draft', async () => {
    store.set(KEY, [draft('a'), draft('b', { category: 'tarot' })])
    const u = await updateDraft(DATE, 'b', {
      status: 'approved',
      slides: [{ kind: 'cover', heading: 'x' }],
      slideImageUrls: ['/api/social/card?s=slide'],
      videoKind: 'kinetic',
    })
    expect(u!.status).toBe('approved')
    expect(u!.videoKind).toBe('kinetic')
    const saved = store.get(KEY) as SocialPostDraft[]
    expect(saved[1].slides).toEqual([{ kind: 'cover', heading: 'x' }])
    expect(saved[0].status).toBe('pending')
  })

  it('returns null for an unknown id without writing', async () => {
    store.set(KEY, [draft('a')])
    expect(await updateDraft(DATE, 'zzz', { status: 'approved' })).toBeNull()
    expect(ops).not.toContain(`set:${KEY}`)
  })

  it('a stale admin variants patch never erases a publish record', async () => {
    store.set(KEY, [
      draft('a', {
        variants: [
          {
            platform: 'instagram',
            caption: 'ig',
            hashtags: [],
            externalId: 'ig_1',
            publishedUrl: 'https://i/1',
            publishedAt: '2026-12-09T15:05:00Z',
            mediaKind: 'carousel',
          },
          { platform: 'threads', caption: 'th', hashtags: [], externalId: 'th_1' },
        ],
      }),
    ])
    // 어드민 화면은 발행 전 스냅샷 — 캡션만 고쳤고 threads variant 는 빠뜨렸다.
    const u = await updateDraft(DATE, 'a', {
      variants: [{ platform: 'instagram', caption: 'edited', hashtags: ['#x'] }],
    })
    const ig = u!.variants.find((v) => v.platform === 'instagram')!
    expect(ig.caption).toBe('edited')
    expect(ig.externalId).toBe('ig_1')
    expect(ig.publishedUrl).toBe('https://i/1')
    expect(ig.publishedAt).toBe('2026-12-09T15:05:00Z')
    expect(ig.mediaKind).toBe('carousel')
    expect(u!.variants.find((v) => v.platform === 'threads')?.externalId).toBe('th_1')
  })
})

describe('updateDraft — an edit changes the words only', () => {
  const uncertain = {
    platform: 'instagram' as const,
    caption: 'ig',
    hashtags: [],
    publishError: 'http_500',
    publishUncertain: true,
  }

  it('a platform missing from the patch stays when it may already be out', async () => {
    store.set(KEY, [
      draft('a', { variants: [uncertain, { platform: 'threads', caption: 'th', hashtags: [] }] }),
    ])
    const u = await updateDraft(DATE, 'a', {
      variants: [{ platform: 'threads', caption: 'new', hashtags: [] }],
    })
    expect(u!.variants).toEqual([{ platform: 'threads', caption: 'new', hashtags: [] }, uncertain])
  })

  it('a held platform that was written anew is added as it is', async () => {
    store.set(KEY, [draft('a', { variants: [uncertain] })])
    const threads = { platform: 'threads' as const, caption: 'now written', hashtags: ['#x'] }
    const u = await updateDraft(DATE, 'a', { variants: [{ ...uncertain, caption: 'n' }, threads] })
    expect(u!.variants).toEqual([{ ...uncertain, caption: 'n' }, threads])
  })
})

describe('when Redis does not answer', () => {
  it('a write that fails once is tried again', async () => {
    store.set(KEY, [draft('a')])
    writeFailures = 1
    expect(await tryUpdateDraft(DATE, 'a', { status: 'rejected' })).toMatchObject({ ok: true })
    expect((store.get(KEY) as SocialPostDraft[])[0].status).toBe('rejected')
  })

  it('tells "not saved" from "no such draft"', async () => {
    store.set(KEY, [draft('a')])
    expect(await tryUpdateDraft(DATE, 'zzz', { status: 'rejected' })).toEqual({
      ok: false,
      reason: 'not_found',
    })
    writeFailures = 99
    expect(await tryUpdateDraft(DATE, 'a', { status: 'rejected' })).toEqual({
      ok: false,
      reason: 'not_saved',
    })
    expect(await updateDraft(DATE, 'a', { status: 'rejected' })).toBeNull()
    expect((store.get(KEY) as SocialPostDraft[])[0].status).toBe('pending')
  })

  it('new drafts that were not stored are not reported as made', async () => {
    writeFailures = 99
    expect(await appendDrafts(DATE, [draft('n')])).toEqual([])
    expect(await replaceSlotDraft(DATE, draft('n'))).toBe(false)
  })

  it('getDraftsOrNull tells an unreadable day from an empty one', async () => {
    expect(await getDraftsOrNull(DATE)).toEqual([])
    store.set(KEY, [draft('a')])
    mgetError = true
    expect(await getDraftsOrNull(DATE)).toBeNull()
  })
})

describe('the list of days', () => {
  const INDEX = 'social:draft-dates'

  it('listDraftDatesOrNull tells an unreadable list from an empty one', async () => {
    expect(await listDraftDatesOrNull()).toEqual([])
    store.set(INDEX, ['2026-12-08'])
    expect(await listDraftDatesOrNull()).toEqual(['2026-12-08'])
    mgetError = true
    expect(await listDraftDatesOrNull()).toBeNull()
  })

  it('a new day joins the days another instance wrote, newest first', async () => {
    store.set(INDEX, ['2026-12-08', '2026-12-07'])
    l1.set(INDEX, ['2026-12-07']) // 다른 인스턴스가 12-08 을 넣기 전의 낡은 목록
    await saveDrafts(DATE, [draft('a')])
    expect(store.get(INDEX)).toEqual([DATE, '2026-12-08', '2026-12-07'])
  })

  it('a failed read of the list never wipes the older days', async () => {
    store.set(INDEX, ['2026-12-08', '2026-12-07'])
    mgetError = true
    expect(await saveDrafts(DATE, [draft('a')])).toBe(true)
    expect(store.get(INDEX)).toEqual(['2026-12-08', '2026-12-07'])
    // 다음 저장 때 다시 들어간다.
    mgetError = false
    await saveDrafts(DATE, [draft('a'), draft('b')])
    expect(store.get(INDEX)).toEqual([DATE, '2026-12-08', '2026-12-07'])
  })
})

describe('publish-aware regeneration', () => {
  it('publishedDraftIds sees status, variant records and durable markers', async () => {
    const drafts = [
      draft('pub', { status: 'published' }),
      draft('rec', {
        variants: [{ platform: 'threads', caption: 't', hashtags: [], externalId: 'x' }],
      }),
      draft('marked'),
      draft('plain'),
    ]
    store.set(publishMarkerKey('marked', 'instagram'), { externalId: 'm', url: 'u', at: 'now' })
    const ids = await publishedDraftIds(drafts)
    expect([...ids].sort()).toEqual(['marked', 'pub', 'rec'])
  })

  it('publishedDraftIds falls back to per-key reads without Redis', async () => {
    redisAvailable = false
    l1.set(publishMarkerKey('m', 'threads'), { externalId: 'x' })
    const ids = await publishedDraftIds([draft('m'), draft('n')])
    expect([...ids]).toEqual(['m'])
  })

  it('replaceSlotDraft swaps an unpublished slot draft only', async () => {
    store.set(KEY, [
      draft('oldA', { category: 'saju', angle: 'A' }),
      draft('other', { category: 'tarot', angle: 'A' }),
    ])
    expect(await replaceSlotDraft(DATE, draft('newA', { category: 'saju', angle: 'A' }))).toBe(true)
    expect((store.get(KEY) as SocialPostDraft[]).map((d) => d.id)).toEqual(['other', 'newA'])
  })

  it('replaceSlotDraft refuses when the slot holds a published draft or a marker', async () => {
    store.set(KEY, [draft('pubA', { category: 'saju', status: 'published' })])
    expect(await replaceSlotDraft(DATE, draft('newA', { category: 'saju', angle: 'A' }))).toBe(
      false
    )
    store.set(KEY, [draft('markedB', { category: 'saju', angle: 'B' })])
    store.set(publishMarkerKey('markedB', 'threads'), { externalId: 'x' })
    expect(await replaceSlotDraft(DATE, draft('newB', { category: 'saju', angle: 'B' }))).toBe(
      false
    )
    expect((store.get(KEY) as SocialPostDraft[]).map((d) => d.id)).toEqual(['markedB'])
  })

  it('regenerateDrafts keeps published and marker-protected drafts', async () => {
    store.set(KEY, [draft('pub', { status: 'published' }), draft('marked'), draft('drop')])
    store.set(publishMarkerKey('marked', 'threads'), { externalId: 'x' })
    const { drafts, created } = await regenerateDrafts(DATE, async () => [draft('fresh')])
    expect(created).toBe(true)
    expect(drafts.map((d) => d.id)).toEqual(['pub', 'marked', 'fresh'])
  })

  it('regenerateDrafts keeps everything when generation is empty', async () => {
    store.set(KEY, [draft('a')])
    const { drafts, created } = await regenerateDrafts(DATE, async () => [])
    expect(created).toBe(false)
    expect(drafts.map((d) => d.id)).toEqual(['a'])
  })
})

describe('getDrafts', () => {
  it('reads Redis directly and tolerates non-array values', async () => {
    store.set(KEY, { not: 'an array' })
    expect(await getDrafts(DATE)).toEqual([])
    store.set(KEY, [draft('a')])
    l1.set(KEY, [draft('stale')])
    expect((await getDrafts(DATE)).map((d) => d.id)).toEqual(['a'])
  })
})
