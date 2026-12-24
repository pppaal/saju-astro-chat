// tests/lib/social/publishIdempotent.test.ts
//
// publishAndRecord — 중복 게시 방지(멱등) 계약:
//  1. 초안×플랫폼 락이 잡혀 있으면(false) 어댑터를 부르지 않는다(null 은 진행).
//  2. 락 안에서 최신 초안을 다시 읽고, 기록·발행 마커가 있으면 스킵.
//  3. 성공 시 발행 마커를 *먼저* 쓰고 그다음 초안 기록 — 초안 쓰기가 실패해도
//     마커가 재발행을 막는다.
//  4. 부분 실패 후 재시도는 실패한 플랫폼만(기존 계약).

import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { SocialPostDraft } from '@/lib/social/types'

const h = vi.hoisted(() => {
  const calls: string[] = []
  const drafts = new Map<string, SocialPostDraft[]>()
  const markers = new Map<string, unknown>()
  const state = {
    lock: true as boolean | null,
    mutateFails: false,
    /** mutator 는 돌았지만 저장이 실패하는 횟수(Redis 쓰기 오류). */
    writeFailures: 0,
    markerReadError: false,
  }
  return { calls, drafts, markers, state }
})

const publishThreads = vi.fn(async (_input: Record<string, unknown>) => {
  h.calls.push('adapter:threads')
  return {
    ok: true,
    platform: 'threads' as const,
    url: 'https://www.threads.net/t/T2',
    externalId: 'T2',
    mediaKind: 'image' as const,
  }
})
const publishInstagram = vi.fn(async (_input: Record<string, unknown>) => {
  h.calls.push('adapter:instagram')
  return {
    ok: true,
    platform: 'instagram' as const,
    externalId: 'IG2',
    mediaKind: 'carousel' as const,
  }
})

vi.mock('@/lib/social/publish/threads', () => ({
  threadsAdapter: {
    platform: 'threads',
    isConfigured: () => true,
    publish: (input: Record<string, unknown>) => publishThreads(input),
  },
}))
vi.mock('@/lib/social/publish/instagram', () => ({
  instagramAdapter: {
    platform: 'instagram',
    isConfigured: () => true,
    publish: (input: Record<string, unknown>) => publishInstagram(input),
  },
}))
vi.mock('@/lib/social/publish/youtube', () => ({
  youtubeAdapter: { platform: 'youtube', isConfigured: () => false, publish: vi.fn() },
}))

vi.mock('@/lib/social/draftStore', () => ({
  publishMarkerKey: (id: string, p: string) => `social:published:${id}:${p}`,
  getDrafts: vi.fn(async (date: string) => structuredClone(h.drafts.get(date) ?? [])),
  mutateDrafts: vi.fn(
    async (date: string, mutator: (d: SocialPostDraft[]) => SocialPostDraft[] | null) => {
      h.calls.push('mutateDrafts')
      if (h.state.mutateFails) return null // 락 경합/읽기 실패 — mutator 가 못 돎
      const next = mutator(structuredClone(h.drafts.get(date) ?? []))
      if (next === null) return null
      if (h.state.writeFailures > 0) {
        h.state.writeFailures -= 1
        return null
      }
      h.drafts.set(date, structuredClone(next))
      return next
    }
  ),
}))

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheSetNx: vi.fn(async (key: string) => {
    h.calls.push(`lock:${key}`)
    return h.state.lock
  }),
  cacheDel: vi.fn(async (key: string) => {
    h.calls.push(`unlock:${key}`)
    return true
  }),
  cacheSet: vi.fn(async (key: string, value: unknown) => {
    h.calls.push(`marker:${key}`)
    h.markers.set(key, structuredClone(value))
    return true
  }),
  cacheGetResult: vi.fn(async (key: string) => {
    if (h.state.markerReadError) return { hit: false, data: null, error: new Error('redis down') }
    return h.markers.has(key) ? { hit: true, data: h.markers.get(key) } : { hit: false, data: null }
  }),
  cacheGetManyResult: vi.fn(async (keys: string[]) => ({
    hit: true,
    data: keys.map((k) => h.markers.get(k) ?? null),
  })),
}))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import { publishAndRecord, publishLockKey } from '@/lib/social/publish'
import { cacheSet } from '@/lib/cache/redis-cache'

const DATE = '2026-12-09'

function baseDraft(over: Partial<SocialPostDraft> = {}): SocialPostDraft {
  return {
    id: 'd1',
    date: DATE,
    locale: 'en',
    category: 'saju',
    cardName: 'Water-Snake day',
    cardImage: '/api/social/card?x=1',
    isReversed: false,
    hook: 'h',
    variants: [
      { platform: 'instagram', caption: 'ig cap', hashtags: ['#koreanastrology'] },
      { platform: 'threads', caption: 'th cap', hashtags: ['#koreanastrology'] },
      { platform: 'youtube', caption: 'yt', hashtags: [] },
    ],
    status: 'pending',
    createdAt: '',
    updatedAt: '',
    ...over,
  }
}

function seed(d: SocialPostDraft) {
  h.drafts.set(d.date, [structuredClone(d)])
  return d
}

function stored(id = 'd1'): SocialPostDraft | undefined {
  return h.drafts.get(DATE)?.find((d) => d.id === id)
}

beforeEach(() => {
  h.calls.length = 0
  h.drafts.clear()
  h.markers.clear()
  h.state.lock = true
  h.state.mutateFails = false
  h.state.writeFailures = 0
  h.state.markerReadError = false
  publishThreads.mockClear()
  publishInstagram.mockClear()
  vi.mocked(cacheSet).mockClear()
})

describe('publishAndRecord — 부분 실패 후 재시도 멱등성', () => {
  it('이미 발행된 플랫폼(IG)은 스킵하고 미발행(Threads)만 재시도한다', async () => {
    const d = seed(
      baseDraft({
        variants: [
          { platform: 'instagram', caption: 'ig cap', hashtags: [], externalId: 'ig_123' },
          { platform: 'threads', caption: 'th cap', hashtags: ['#koreanastrology'] },
          { platform: 'youtube', caption: 'yt', hashtags: [] },
        ],
      })
    )
    const { results } = await publishAndRecord(d)

    expect(publishInstagram).not.toHaveBeenCalled()
    expect(publishThreads).toHaveBeenCalledTimes(1)
    expect(results.find((r) => r.platform === 'instagram')).toMatchObject({
      ok: false,
      skipped: 'already_published',
    })
    expect(results.find((r) => r.platform === 'threads')?.ok).toBe(true)
    expect(results.find((r) => r.platform === 'youtube')?.skipped).toBe('not_configured')
  })

  it('already_published 스킵은 기존 발행 기록(variant)을 건드리지 않는다', async () => {
    const d = seed(
      baseDraft({
        variants: [
          { platform: 'instagram', caption: 'ig cap', hashtags: [], externalId: 'ig_123' },
          { platform: 'threads', caption: 'th cap', hashtags: [] },
        ],
      })
    )
    const { draft: updated } = await publishAndRecord(d)
    const ig = updated?.variants.find((v) => v.platform === 'instagram')
    expect(ig?.externalId).toBe('ig_123')
    expect(ig?.publishError).toBeUndefined()
    expect(stored()?.variants.find((v) => v.platform === 'instagram')?.externalId).toBe('ig_123')
  })
})

describe('publishAndRecord — 락', () => {
  it('락이 잡혀 있으면(false) 어댑터를 부르지 않고 locked 로 스킵, 기록도 안 쓴다', async () => {
    const d = seed(baseDraft())
    h.state.lock = false
    const { results, draft } = await publishAndRecord(d, ['threads'])
    expect(publishThreads).not.toHaveBeenCalled()
    expect(results).toEqual([{ ok: false, platform: 'threads', skipped: 'locked' }])
    expect(h.calls).not.toContain('mutateDrafts')
    expect(h.calls.some((c) => c.startsWith('marker:'))).toBe(false)
    // 남이 잡은 락은 해제하지 않는다.
    expect(h.calls.some((c) => c.startsWith('unlock:'))).toBe(false)
    expect(draft?.id).toBe('d1')
  })

  it('락 확인 불가(null — Redis 없음)면 단일 실행 가정으로 진행(해제할 락 없음)', async () => {
    const d = seed(baseDraft())
    h.state.lock = null
    const { results } = await publishAndRecord(d, ['threads'])
    expect(publishThreads).toHaveBeenCalledTimes(1)
    expect(results[0].ok).toBe(true)
    expect(h.calls.some((c) => c.startsWith('unlock:'))).toBe(false)
  })

  it('락 키 형식 + 기록이 끝난 뒤에 해제', async () => {
    const d = seed(baseDraft())
    await publishAndRecord(d, ['threads'])
    const key = publishLockKey('d1', 'threads')
    expect(key).toBe('social:lock:publish:d1:threads')
    expect(h.calls[0]).toBe(`lock:${key}`)
    expect(h.calls.indexOf(`unlock:${key}`)).toBeGreaterThan(h.calls.indexOf('mutateDrafts'))
  })
})

describe('publishAndRecord — 최신 상태 재확인 + 마커', () => {
  it('넘겨받은 초안이 낡았어도 저장소 최신본에 기록이 있으면 스킵', async () => {
    const stale = baseDraft()
    seed(
      baseDraft({
        variants: [
          { platform: 'threads', caption: 'th cap', hashtags: [], externalId: 'T1' },
          { platform: 'instagram', caption: 'ig cap', hashtags: [] },
        ],
      })
    )
    const { results } = await publishAndRecord(stale, ['threads'])
    expect(publishThreads).not.toHaveBeenCalled()
    expect(results[0].skipped).toBe('already_published')
  })

  it('발행 마커가 있으면 초안 기록이 없어도 어댑터를 부르지 않는다', async () => {
    const d = seed(baseDraft())
    h.markers.set('social:published:d1:threads', { externalId: 'T1', at: '2026-12-09T15:00:00Z' })
    const { results } = await publishAndRecord(d, ['threads'])
    expect(publishThreads).not.toHaveBeenCalled()
    expect(results[0].skipped).toBe('already_published')
  })

  it('마커를 읽을 수 없으면(Redis 오류) 발행하지 않는다 — fail closed', async () => {
    const d = seed(baseDraft())
    h.state.markerReadError = true
    const { results } = await publishAndRecord(d, ['threads'])
    expect(publishThreads).not.toHaveBeenCalled()
    expect(results[0]).toMatchObject({ ok: false, error: 'publish_state_unreadable' })
  })

  it('저장소에서 초안이 사라졌으면(재생성 경합) 발행하지 않는다', async () => {
    const d = baseDraft({ id: 'gone' })
    seed(baseDraft())
    const { results } = await publishAndRecord(d, ['threads'])
    expect(publishThreads).not.toHaveBeenCalled()
    expect(results[0]).toMatchObject({ ok: false, error: 'draft_not_found' })
  })
})

describe('publishAndRecord — 성공 기록', () => {
  it('마커를 초안 기록보다 먼저 쓰고, 마커 값은 {externalId,url,at} · TTL 60일', async () => {
    const d = seed(baseDraft())
    await publishAndRecord(d, ['threads'])
    const markerIdx = h.calls.indexOf('marker:social:published:d1:threads')
    expect(markerIdx).toBeGreaterThan(h.calls.indexOf('adapter:threads'))
    expect(markerIdx).toBeLessThan(h.calls.indexOf('mutateDrafts'))
    const [key, value, ttl] = vi.mocked(cacheSet).mock.calls[0]
    expect(key).toBe('social:published:d1:threads')
    expect(value).toMatchObject({ externalId: 'T2', url: 'https://www.threads.net/t/T2' })
    expect(typeof (value as { at: string }).at).toBe('string')
    expect(ttl).toBe(60 * 24 * 60 * 60)
  })

  it('variant 에 externalId·publishedUrl·publishedAt·mediaKind, 상태 published', async () => {
    const d = seed(baseDraft())
    const { draft } = await publishAndRecord(d, ['threads'])
    const th = stored()?.variants.find((v) => v.platform === 'threads')
    expect(th).toMatchObject({
      externalId: 'T2',
      publishedUrl: 'https://www.threads.net/t/T2',
      mediaKind: 'image',
    })
    expect(Date.parse(th?.publishedAt ?? '')).toBeGreaterThan(0)
    expect(stored()?.status).toBe('published')
    expect(draft?.status).toBe('published')
    // 마커 시각과 기록 시각이 같다.
    const marker = h.markers.get('social:published:d1:threads') as { at: string }
    expect(th?.publishedAt).toBe(marker.at)
  })

  it('초안 쓰기가 실패해도 마커가 남아 같은 초안의 재발행을 막는다', async () => {
    const d = seed(baseDraft())
    h.state.mutateFails = true
    const first = await publishAndRecord(d, ['threads'])
    expect(first.results[0].ok).toBe(true)
    expect(first.draft).toBeNull()
    // 초안에는 기록이 없다(쓰기 실패).
    expect(stored()?.variants.find((v) => v.platform === 'threads')?.externalId).toBeUndefined()

    h.state.mutateFails = false
    const second = await publishAndRecord(d, ['threads'])
    expect(publishThreads).toHaveBeenCalledTimes(1)
    expect(second.results[0].skipped).toBe('already_published')
  })

  it('"결과 불명" 표시는 저장이 한 번 실패해도 다시 써서 남긴다 — 자동 발행이 다시 고르지 않게', async () => {
    seed(baseDraft())
    h.state.writeFailures = 1
    publishThreads.mockResolvedValueOnce({
      ok: false,
      platform: 'threads',
      error: 'http_500',
      uncertain: true,
    } as never)
    const { draft } = await publishAndRecord(baseDraft(), ['threads'])
    const threads = stored()!.variants.find((v) => v.platform === 'threads')
    expect(threads).toMatchObject({ publishUncertain: true, publishError: 'http_500' })
    expect(draft).toEqual(stored())
  })

  describe('올라갔는지 모르는 글 — 확인했다는 말 없이는 아무도 다시 올리지 못한다', () => {
    const unsure = () =>
      seed(
        baseDraft({
          variants: [
            { platform: 'instagram', caption: 'ig cap', hashtags: [] },
            {
              platform: 'threads',
              caption: 'th cap',
              hashtags: [],
              publishError: 'publish: 503',
              publishUncertain: true,
            },
          ],
        })
      )

    it('건너뛰고 기록도 그대로 둔다 — 다른 곳은 평소처럼 올린다', async () => {
      const d = unsure()
      const only = await publishAndRecord(d, ['threads'])
      expect(only.results).toEqual([{ ok: false, platform: 'threads', skipped: 'maybe_posted' }])
      // 화면이 그대로 그릴 수 있게 지금 저장된 글을 돌려준다.
      expect(only.draft).toEqual(stored())
      expect(stored()).toEqual(d)

      const both = await publishAndRecord(d, ['instagram', 'threads'])
      expect(both.results.map((r) => r.skipped ?? r.ok)).toEqual([true, 'maybe_posted'])
      expect(publishThreads).not.toHaveBeenCalled()
      expect(stored()!.variants[1]).toEqual(d.variants[1])
    })

    it('화면이 모르는 사이에 생긴 표시여도 막는다 — 판단은 락 안의 최신 글로 한다', async () => {
      const seenOnScreen = baseDraft()
      unsure()
      const { results } = await publishAndRecord(seenOnScreen, ['threads'])
      expect(results[0].skipped).toBe('maybe_posted')
      expect(publishThreads).not.toHaveBeenCalled()
    })

    it('사람이 확인했다고 한 곳만 다시 올리고, 올라가면 표시를 지운다', async () => {
      const d = unsure()
      const other = await publishAndRecord(d, ['threads'], { again: ['instagram'] })
      expect(other.results[0].skipped).toBe('maybe_posted')
      const { results } = await publishAndRecord(d, ['threads'], { again: ['threads'] })
      expect(results[0].ok).toBe(true)
      expect(stored()!.variants[1]).toMatchObject({ externalId: 'T2' })
      expect(stored()!.variants[1].publishUncertain).toBeUndefined()
    })
  })

  it('실패는 publishError 로 기록하되 상태는 바꾸지 않는다', async () => {
    const d = seed(baseDraft())
    publishThreads.mockImplementationOnce(async () => {
      h.calls.push('adapter:threads')
      return { ok: false, platform: 'threads', error: 'publish: 400 bad' } as never
    })
    const { results } = await publishAndRecord(d, ['threads'])
    expect(results[0].ok).toBe(false)
    expect(h.markers.size).toBe(0)
    const th = stored()?.variants.find((v) => v.platform === 'threads')
    expect(th?.publishError).toBe('publish: 400 bad')
    expect(stored()?.status).toBe('pending')
  })
})

describe('publishAndRecord — 입력 조립', () => {
  it('IG 에만 캐러셀 슬라이드(절대 URL)를 넘기고, Threads 입력엔 없다', async () => {
    const d = seed(
      baseDraft({
        slideImageUrls: ['/api/social/card?s=slide&i=1', '/api/social/card?s=slide&i=2'],
      })
    )
    await publishAndRecord(d, ['instagram', 'threads'])
    const igInput = publishInstagram.mock.calls[0][0] as { carouselImageUrls?: string[] }
    expect(igInput.carouselImageUrls).toHaveLength(2)
    for (const u of igInput.carouselImageUrls ?? [])
      expect(u).toMatch(/^https?:\/\/.+\/api\/social\/card\?s=slide/)
    const thInput = publishThreads.mock.calls[0][0] as {
      carouselImageUrls?: string[]
      imageUrl?: string
    }
    expect(thInput.carouselImageUrls).toBeUndefined()
    // 기본 카드는 발행 시점에 JPEG(fmt=jpg) 로.
    expect(thInput.imageUrl).toMatch(/^https?:\/\/.+\/api\/social\/card\?x=1&fmt=jpg$/)
    expect(stored()?.variants.find((v) => v.platform === 'instagram')?.mediaKind).toBe('carousel')
  })

  it('슬라이드가 2장 미만이면 캐러셀 입력을 만들지 않는다', async () => {
    const d = seed(baseDraft({ slideImageUrls: ['/only-one'] }))
    await publishAndRecord(d, ['instagram'])
    const igInput = publishInstagram.mock.calls[0][0] as { carouselImageUrls?: string[] }
    expect(igInput.carouselImageUrls).toBeUndefined()
  })

  it('저장된 초안도 발행 시점 태그 규칙 — IG 앞 5개, Threads 는 카테고리 고정 토픽', async () => {
    const d = seed(
      baseDraft({
        category: 'zodiac',
        variants: [
          {
            platform: 'instagram',
            caption: 'ig cap',
            hashtags: [
              '#chinesezodiac',
              '#koreanastrology',
              '#ChineseZodiac',
              '#yearofthehorse',
              '#zodiacsigns',
              '#horoscope',
              '#dailyhoroscope',
            ],
          },
          { platform: 'threads', caption: 'th cap', hashtags: ['#koreanastrology'] },
          { platform: 'youtube', caption: 'yt', hashtags: [] },
        ],
      })
    )
    await publishAndRecord(d, ['instagram', 'threads'])
    const igInput = publishInstagram.mock.calls[0][0] as { hashtags: string[] }
    expect(igInput.hashtags).toEqual([
      '#chinesezodiac',
      '#koreanastrology',
      '#yearofthehorse',
      '#zodiacsigns',
      '#horoscope',
    ])
    const thInput = publishThreads.mock.calls[0][0] as { hashtags: string[]; topicTag?: string }
    expect(thInput.topicTag).toBe('Chinese Zodiac')
    expect(thInput.hashtags).toEqual([])
    // 저장된 초안의 태그는 그대로(발행 입력만 정리).
    expect(stored()?.variants.find((v) => v.platform === 'instagram')?.hashtags).toHaveLength(7)
  })

  it('타로 초안 — IG 에서 #koreanastrology 제외, 카드 아트(webp) 대신 브랜디드 JPEG 카드', async () => {
    const d = seed(
      baseDraft({
        category: 'tarot',
        cardName: 'Three of Cups (upright)',
        cardImage: '/images/tarot/23-three-of-cups.webp',
        hook: 'your group chat is the medicine',
        variants: [
          {
            platform: 'instagram',
            caption: 'ig cap',
            hashtags: ['#tarot', '#koreanastrology', '#dailytarot', '#threeofcups'],
          },
          { platform: 'threads', caption: 'th cap', hashtags: ['#koreanastrology'] },
          { platform: 'youtube', caption: 'yt', hashtags: [] },
        ],
      })
    )
    await publishAndRecord(d, ['instagram', 'threads'])
    const igInput = publishInstagram.mock.calls[0][0] as { hashtags: string[]; imageUrl?: string }
    expect(igInput.hashtags).toEqual(['#tarot', '#dailytarot', '#threeofcups'])
    for (const input of [igInput, publishThreads.mock.calls[0][0] as { imageUrl?: string }]) {
      expect(input.imageUrl).toMatch(/^https?:\/\/.+\/api\/social\/card\?/)
      const q = new URL(input.imageUrl!).searchParams
      expect(q.get('v')).toBe('tarot')
      expect(q.get('t')).toBe('Three of Cups (upright)')
      expect(q.get('fmt')).toBe('jpg')
    }
    expect((publishThreads.mock.calls[0][0] as { topicTag?: string }).topicTag).toBe('Tarot')
  })

  it('카테고리 없는 옛 초안은 타로 토픽, 캐러셀 슬라이드 URL 은 그대로', async () => {
    const slides = ['/api/social/card?s=slide&i=1&fmt=jpg', '/api/social/card?s=slide&i=2&fmt=jpg']
    const d = seed(baseDraft({ category: undefined, slideImageUrls: slides }))
    await publishAndRecord(d, ['instagram', 'threads'])
    const igInput = publishInstagram.mock.calls[0][0] as { carouselImageUrls?: string[] }
    expect(igInput.carouselImageUrls?.map((u) => new URL(u).pathname + new URL(u).search)).toEqual(
      slides
    )
    expect((publishThreads.mock.calls[0][0] as { topicTag?: string }).topicTag).toBe('Tarot')
  })
})

describe('publishAndRecord — 영어 전용 게이트 (Threads·Instagram)', () => {
  it('캡션에 한글이 있으면 어느 플랫폼에도 올리지 않고 not_english 로 기록한다', async () => {
    const d = seed(
      baseDraft({
        variants: [
          { platform: 'instagram', caption: 'ig cap', hashtags: ['#사주'] },
          { platform: 'threads', caption: '오늘은 쉬어가요', hashtags: [] },
          { platform: 'youtube', caption: 'yt', hashtags: [] },
        ],
      })
    )
    const { results } = await publishAndRecord(d)
    expect(publishInstagram).not.toHaveBeenCalled()
    expect(publishThreads).not.toHaveBeenCalled()
    expect(results.find((r) => r.platform === 'instagram')).toMatchObject({
      ok: false,
      error: 'not_english',
    })
    expect(results.find((r) => r.platform === 'threads')).toMatchObject({
      ok: false,
      error: 'not_english',
    })
    expect(stored()?.variants.find((v) => v.platform === 'threads')?.publishError).toBe(
      'not_english'
    )
    expect(stored()?.status).toBe('pending')
  })

  it('locale 이 en 이 아닌 초안(레거시 ko)은 영어 문구여도 올리지 않는다', async () => {
    const d = seed(baseDraft({ locale: 'ko' }))
    const { results } = await publishAndRecord(d, ['threads'])
    expect(publishThreads).not.toHaveBeenCalled()
    expect(results[0]).toMatchObject({ ok: false, error: 'not_english' })
  })

  it('카드 후크(이미지에 박히는 글자)에 한글이 있어도 막는다 — 간지 한자는 통과', async () => {
    seed(baseDraft({ hook: '오늘의 일진' }))
    expect((await publishAndRecord(stored()!, ['threads'])).results[0]).toMatchObject({
      error: 'not_english',
    })
    publishThreads.mockClear()
    const ok = seed(baseDraft({ id: 'd2', hook: 'A Water-Snake day (癸巳) for slow wins' }))
    const { results } = await publishAndRecord(ok, ['threads'])
    expect(publishThreads).toHaveBeenCalledTimes(1)
    expect(results[0].ok).toBe(true)
  })
})
