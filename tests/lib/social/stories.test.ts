// tests/lib/social/stories.test.ts
//
// IG 스토리(stories.ts + schedule 스토리 슬롯) — Graph API 는 fetch mock, Redis 는 메모리 mock.
//   · 하루 계획(2장 기본, 타로 날 3장, 최대 3) · 킬스위치 · 슬롯 시각(ET 하루 경계, EST/EDT)
//   · 프레임 이미지 URL·문구(엔진 사실 + 이미 검사를 지난 초안 후크만, 공휴일엔 "조심" 문구·밤 종이 없음)
//   · 멱등(겹친 크론 실행에도 프레임당 한 번 — 클레임 먼저, 실패 시 해제, 결과 불명은 쥔 채)
//   · 실패 격리(절대 throw 하지 않음) · 피드 상한·발행 마커를 건드리지 않음 · 어드민 상태 집계.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { SocialPostDraft, SocialSlide } from '@/lib/social/types'

const h = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  drafts: [] as unknown[],
  markers: new Map<string, { at?: string }>(),
  setNxNull: false,
  readError: false,
  fetchDelayMs: 0,
}))

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/igToken', () => ({ getIgAccessToken: vi.fn(async () => 'tok-secret') }))
vi.mock('@/lib/cache/redis-cache', () => {
  const clone = (v: unknown) => (v === undefined ? null : JSON.parse(JSON.stringify(v)))
  const down = () => ({ hit: false, data: null, error: new Error('redis down') })
  return {
    cacheSetNx: vi.fn(async (k: string, v: string) => {
      if (h.setNxNull) return null
      if (h.store.has(k)) return false
      h.store.set(k, v)
      return true
    }),
    cacheDelIfValue: vi.fn(async (k: string, v: string) => {
      if (h.store.get(k) !== v) return false
      h.store.delete(k)
      return true
    }),
    cacheGetManyResult: vi.fn(async (keys: string[]) =>
      h.readError
        ? down()
        : { hit: true, data: keys.map((k) => (h.store.has(k) ? clone(h.store.get(k)) : null)) }
    ),
    cacheGetResult: vi.fn(async (k: string) =>
      h.readError
        ? down()
        : h.store.has(k)
          ? { hit: true, data: clone(h.store.get(k)) }
          : { hit: false, data: null }
    ),
    cacheGet: vi.fn(async (k: string) => (h.store.has(k) ? clone(h.store.get(k)) : null)),
    cacheSet: vi.fn(async (k: string, v: unknown) => {
      h.store.set(k, clone(v))
      return true
    }),
    cacheSetResult: vi.fn(async (k: string, v: unknown) => {
      h.store.set(k, clone(v))
      return { ok: true }
    }),
    cacheDel: vi.fn(async (k: string) => h.store.delete(k) || true),
  }
})
vi.mock('@/lib/social/draftStore', () => ({
  getDrafts: vi.fn(async () => h.drafts),
  publishMarkerKey: (id: string, p: string) => `social:published:${id}:${p}`,
}))
vi.mock('@/lib/social/publish/marker', () => ({
  readPublishMarkers: vi.fn(async () => h.markers),
  markerMapKey: (id: string, p: string) => `${id}:${p}`,
}))
vi.mock('@/lib/social/pause', () => ({
  isPaused: vi.fn(async () => ({ paused: false, by: null, until: null })),
}))

import {
  MAX_STORY_ATTEMPTS,
  buildStoryFrame,
  goodForItems,
  readStoryStatus,
  runIgStories,
  sexagenaryIndex,
  storyRunAhead,
  storyClaimKey,
  storyStateKey,
} from '@/lib/social/stories'
import {
  IG_DAILY_HARD_CAP,
  IG_STORIES_HARD_CAP,
  duePublishCount,
  igStoriesEnabled,
  igStoriesPerDay,
  storyFramesForDate,
  storySlotPhase,
  storyTarotDay,
} from '@/lib/social/schedule'
import { socialDayKey } from '@/lib/social/dayKey'
import { artFactsFor, artFor } from '@/lib/social/inkArt'
import { artKeyString } from '@/lib/social/cardDesign/ink/params'
import { tarotArtKey } from '@/lib/social/cardImageUrl'
import { holidayNameEn } from '@/lib/social/holidays'
import { textProblem } from '@/lib/social/visualText'
import { getDrafts } from '@/lib/social/draftStore'
import { isPaused } from '@/lib/social/pause'

/* ---------- fixtures ---------- */

// 2026-12-16 = 甲子(나무 쥐, JDN 홀수 → 타로 없는 날) · 2026-12-17 = 乙丑(나무 소, 타로 날)
// 2027-01-01 = 庚辰(쇠 용, 새해 첫날 — 공휴일·타로 날) · 2026-12-25 = 癸酉(크리스마스, 타로 날)
const DAY = '2026-12-17'
const PLAIN_DAY = '2026-12-16'
const HOLIDAY = '2027-01-01'

type Opts = Partial<SocialPostDraft> & {
  igPublishedAt?: string
  mediaKind?: 'image' | 'carousel' | 'reel'
}

function mk(id: string, o: Opts = {}): SocialPostDraft {
  const { igPublishedAt, mediaKind, ...rest } = o
  return {
    id,
    date: DAY,
    locale: 'en',
    category: 'saju',
    cardName: 'Wood Ox day',
    cardImage: '/api/social/card?v=saju',
    isReversed: false,
    hook: 'Slow and steady wins the Wood Ox day.',
    status: 'pending',
    createdAt: '',
    updatedAt: '',
    angle: 'A',
    variants: [
      {
        platform: 'instagram',
        caption: 'A calm read for the day.',
        hashtags: [],
        ...(igPublishedAt !== undefined
          ? { publishedAt: igPublishedAt, externalId: `ig-${id}`, mediaKind: mediaKind ?? 'image' }
          : {}),
      },
      { platform: 'threads', caption: 'A calm read for the day.', hashtags: [] },
    ],
    ...rest,
  }
}

const SLIDES: SocialSlide[] = [
  {
    kind: 'cover',
    heading: 'Three quiet signals for a Wood day',
    body: 'Small moves, steady pace.',
  },
  { kind: 'detail', heading: 'Start small', body: 'One clear step.' },
  { kind: 'cta', heading: 'More on our profile' },
]

function carouselDraft(published: boolean, date = DAY): SocialPostDraft {
  return mk('carousel1', {
    date,
    category: 'zodiac',
    cardName: 'Ox',
    hook: 'The Ox keeps a patient pace today.',
    slides: SLIDES,
    slideImageUrls: SLIDES.map((_, i) => `/api/social/card?s=slide&i=${i}`),
    tone: 'night',
    ...(published ? { igPublishedAt: `${date}T19:06:00.000Z`, mediaKind: 'carousel' } : {}),
  })
}

function tarotDraft(date = DAY): SocialPostDraft {
  return mk('tarot1', {
    date,
    category: 'tarot',
    cardName: 'The Star',
    hook: 'The Star asks for a slow, honest reset.',
  })
}

function dayDrafts(date = DAY): SocialPostDraft[] {
  return [
    mk('saju-b', { date, angle: 'B', hook: 'Plans made today tend to hold.' }),
    mk('saju-a', { date }),
    mk('cal-a', { date, category: 'calendar', hook: 'A good week to sort the paperwork.' }),
    carouselDraft(false, date),
    tarotDraft(date),
  ]
}

/* ---------- Graph API mock ---------- */

type Call = { url: string; params: Record<string, string> }
const calls: Call[] = []
let responder: (c: Call) => Response | Promise<Response>

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

let seq = 0
function okResponder() {
  return (c: Call) => {
    seq += 1
    return c.url.endsWith('/media_publish')
      ? json({ id: `STORY_${c.params.creation_id}` })
      : json({ id: `C${seq}` })
  }
}

const containers = () => calls.filter((c) => c.url.endsWith('/media'))
const publishes = () => calls.filter((c) => c.url.endsWith('/media_publish'))

const at = (iso: string) => new Date(iso)
const run = (iso: string, deadlineMs = Date.now() + 200_000) => {
  const now = at(iso)
  return runIgStories({ date: socialDayKey(now), now, deadlineMs })
}

function storyParams(url: string): URLSearchParams {
  return new URLSearchParams(url.slice(url.indexOf('?') + 1))
}

const originalEnv = process.env

beforeEach(() => {
  vi.clearAllMocks()
  h.store.clear()
  h.markers = new Map()
  h.drafts = dayDrafts()
  h.setNxNull = false
  h.readError = false
  h.fetchDelayMs = 0
  calls.length = 0
  seq = 0
  responder = okResponder()
  process.env = {
    ...originalEnv,
    IG_USER_ID: '1784',
    IG_ACCESS_TOKEN: 'env-token',
    NEXT_PUBLIC_BASE_URL: 'https://destinypal.com',
    SOCIAL_AUTO_PUBLISH: 'en',
  }
  delete process.env.SOCIAL_IG_STORIES
  delete process.env.SOCIAL_IG_STORIES_PER_DAY
  vi.mocked(isPaused).mockResolvedValue({ paused: false, by: null, until: null })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const params = Object.fromEntries(new URLSearchParams(init?.body ? String(init.body) : ''))
      const call = { url: String(url), params }
      calls.push(call)
      if (h.fetchDelayMs) await new Promise((r) => setTimeout(r, h.fetchDelayMs))
      return responder(call)
    })
  )
})

afterEach(() => {
  process.env = originalEnv
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

/* ---------- 하루 계획·상한·킬스위치 ---------- */

describe('story plan per day', () => {
  it('타로 날 판정은 JDN 짝수(결정론)', () => {
    expect(storyTarotDay(DAY)).toBe(true)
    expect(storyTarotDay(PLAIN_DAY)).toBe(false)
    expect(storyTarotDay('not-a-date')).toBe(false)
  })

  it('기본 2장(아침·새 글), 타로 날엔 3장 — 언제나 3 이하', () => {
    expect(storyFramesForDate(PLAIN_DAY, 2)).toEqual(['morning', 'newpost'])
    expect(storyFramesForDate(DAY, 2)).toEqual(['morning', 'newpost', 'tarot'])
    expect(storyFramesForDate(PLAIN_DAY, 1)).toEqual(['morning'])
    expect(storyFramesForDate(DAY, 1)).toEqual(['morning'])
    expect(storyFramesForDate(DAY, 0)).toEqual([])
    expect(storyFramesForDate(PLAIN_DAY, 3)).toEqual(['morning', 'newpost', 'tarot'])
    for (const n of [5, 99, Number.NaN, -1]) {
      expect(storyFramesForDate(DAY, n).length).toBeLessThanOrEqual(IG_STORIES_HARD_CAP)
    }
    expect(IG_STORIES_HARD_CAP).toBe(3)
    // 한 달 내내 하루 2~3장.
    for (let i = 1; i <= 31; i++) {
      const d = `2027-01-${String(i).padStart(2, '0')}`
      const n = storyFramesForDate(d).length
      expect(n === 2 || n === 3).toBe(true)
    }
  })

  it('SOCIAL_IG_STORIES_PER_DAY 파싱 — 기본 2, 최대 3, 0 허용, 이상한 값은 기본', () => {
    expect(igStoriesPerDay()).toBe(2)
    const cases: Array<[string, number]> = [
      ['3', 3],
      ['9', 3],
      ['0', 0],
      ['1', 1],
      ['abc', 2],
      ['-1', 2],
      [' 2 ', 2],
    ]
    for (const [raw, want] of cases) {
      process.env.SOCIAL_IG_STORIES_PER_DAY = raw
      expect(igStoriesPerDay()).toBe(want)
    }
  })

  it('SOCIAL_IG_STORIES 킬스위치 — off/false/0 만 끈다', () => {
    expect(igStoriesEnabled()).toBe(true)
    for (const v of ['off', 'OFF', 'false', '0', ' off ']) {
      process.env.SOCIAL_IG_STORIES = v
      expect(igStoriesEnabled()).toBe(false)
    }
    for (const v of ['on', '1', 'true', '']) {
      process.env.SOCIAL_IG_STORIES = v
      expect(igStoriesEnabled()).toBe(true)
    }
  })

  it('피드 상한은 그대로 3 — 스토리는 피드 몫을 바꾸지 않는다', async () => {
    expect(IG_DAILY_HARD_CAP).toBe(3)
    const now = at('2026-12-17T13:05:00Z')
    const before = duePublishCount('instagram', now)
    await run('2026-12-17T13:05:00Z')
    expect(publishes()).toHaveLength(1)
    expect(duePublishCount('instagram', now)).toBe(before)
    // 스토리는 자기 키만 쓴다 — 발행 마커·초안 기록 없음.
    for (const k of h.store.keys()) {
      expect(k.startsWith('social:story:') || k.startsWith('social:lock:story:')).toBe(true)
    }
    expect(h.drafts.every((d) => (d as SocialPostDraft).variants[0].externalId === undefined)).toBe(
      true
    )
  })
})

/* ---------- 슬롯 시각·시간대 경계 ---------- */

describe('story slots (US-Eastern day)', () => {
  it('아침 13–17 UTC, 새 글 19–23 UTC, 타로 01–03 UTC(같은 ET 하루의 저녁)', () => {
    const phase = (f: 'morning' | 'newpost' | 'tarot', iso: string) => storySlotPhase(f, at(iso))
    expect(phase('morning', '2026-12-17T12:05:00Z')).toBe('before')
    expect(phase('morning', '2026-12-17T13:05:00Z')).toBe('open')
    expect(phase('morning', '2026-12-17T15:05:00Z')).toBe('open')
    expect(phase('morning', '2026-12-17T17:05:00Z')).toBe('last')
    expect(phase('morning', '2026-12-17T19:05:00Z')).toBe('after')
    expect(phase('newpost', '2026-12-17T17:05:00Z')).toBe('before')
    expect(phase('newpost', '2026-12-17T19:05:00Z')).toBe('open')
    expect(phase('newpost', '2026-12-17T23:05:00Z')).toBe('last')
    expect(phase('newpost', '2026-12-18T01:05:00Z')).toBe('after')
    expect(phase('tarot', '2026-12-17T23:05:00Z')).toBe('before')
    expect(phase('tarot', '2026-12-18T01:05:00Z')).toBe('open')
    expect(phase('tarot', '2026-12-18T03:05:00Z')).toBe('last')
    // 다음 ET 하루의 첫 크론(12:05 UTC)에서는 아직 아무 슬롯도 아니다.
    expect(phase('tarot', '2026-12-18T12:05:00Z')).toBe('before')
  })

  it('01:05 UTC(EST 8:05pm)는 전날 ET 날짜로 타로를 올린다', async () => {
    expect(socialDayKey(at('2026-12-18T01:05:00Z'))).toBe(DAY)
    const r = await run('2026-12-18T01:05:00Z')
    expect(r.status).toBe('ran')
    expect(r.frames).toEqual([expect.objectContaining({ frame: 'tarot', result: 'published' })])
    expect(h.store.get(storyStateKey(DAY, 'tarot'))).toMatchObject({ status: 'published' })
    expect(h.store.has(storyStateKey('2026-12-18', 'tarot'))).toBe(false)
  })

  it('여름(EDT): 03:05 UTC 는 전날 11:05pm ET — 타로 마지막 따라잡기', async () => {
    const now = at('2026-07-01T03:05:00Z')
    expect(socialDayKey(now)).toBe('2026-06-30')
    expect(storySlotPhase('tarot', now)).toBe('last')
    expect(storySlotPhase('morning', at('2026-06-30T13:05:00Z'))).toBe('open') // 9:05am EDT
  })

  it('타로 없는 날 01:05 UTC 는 슬롯 없음 — Meta 호출 없음', async () => {
    h.drafts = dayDrafts(PLAIN_DAY)
    const r = await run('2026-12-17T01:05:00Z') // = 2026-12-16 ET 저녁
    expect(r.status).toBe('no_slot')
    expect(calls).toHaveLength(0)
  })

  it('12:05 UTC 는 아직 슬롯 없음', async () => {
    const r = await run('2026-12-17T12:05:00Z')
    expect(r.status).toBe('no_slot')
    expect(getDrafts).not.toHaveBeenCalled()
    expect(calls).toHaveLength(0)
  })
})

/* ---------- 프레임 내용 ---------- */

describe('frame content (engine facts + checked draft hooks only)', () => {
  const input = (o: Partial<Parameters<typeof buildStoryFrame>[1]> = {}) => ({
    date: DAY,
    drafts: h.drafts as SocialPostDraft[],
    markers: new Map(),
    last: false,
    ...o,
  })

  it('60갑자 순번 — 2026-12-16 甲子 = 0, 모든 쌍이 천간·지지와 맞다', () => {
    const f = artFactsFor(PLAIN_DAY)
    expect(sexagenaryIndex(f.stemIndex, f.branchIndex)).toBe(0)
    const g = artFactsFor(DAY)
    expect(sexagenaryIndex(g.stemIndex, g.branchIndex)).toBe(1)
    for (let n = 0; n < 60; n++) expect(sexagenaryIndex(n % 10, n % 12)).toBe(n)
  })

  it('Good for 항목 — 엔진 오행 타이밍 표(공휴일 표 우선)', () => {
    expect(goodForItems('wood', false)).toEqual(['Starting', 'Planning', 'New conversations'])
    expect(goodForItems('metal', false)).toEqual(['Deciding', 'Wrapping up', 'Cutting ties'])
    expect(goodForItems('metal', true)).toEqual(['Deciding', 'Finishing'])
    expect(goodForItems('water', true)).toEqual(goodForItems('water', false))
  })

  it('아침: 60일 고리 + 일주 인장 + "Today is a Wood Ox day" + 사주 A 후크 + Good for', () => {
    const b = buildStoryFrame('morning', input())
    expect(b.kind).toBe('ready')
    if (b.kind !== 'ready') return
    expect(b.source).toBe('saju-a')
    const p = storyParams(b.url)
    expect(b.url.startsWith('/api/social/card?')).toBe(true)
    expect(p.get('s')).toBe('story')
    expect(p.get('a')).toBe('ring:1')
    expect(p.get('g')).toBe('乙丑')
    expect(p.get('t')).toBe('Today is a Wood Ox day')
    expect(p.get('h')).toBe('Slow and steady wins the Wood Ox day.')
    expect(p.get('li')).toBe('Good for:Starting|Planning|New conversations')
    expect(p.get('tone')).toBe('day')
    expect(p.get('dl')).toBe('Thu · Dec 17')
    expect(p.get('lang')).toBe('en')
    expect(p.get('k')).toBeNull()
    for (const t of b.texts) expect(textProblem(t, { onHoliday: false })).toBeNull()
  })

  it('아침: 사주 초안이 금지 문구에 걸리면 캘린더 후크, 초안이 없으면 엔진 고정 문구', () => {
    h.drafts = [
      mk('saju-a', { hook: 'Comment below if this is you.' }),
      mk('cal-a', { category: 'calendar', hook: 'A good week to sort the paperwork.' }),
    ]
    const b1 = buildStoryFrame('morning', input())
    expect(b1.kind === 'ready' && b1.source).toBe('cal-a')
    h.drafts = []
    const b2 = buildStoryFrame('morning', input())
    expect(b2.kind).toBe('ready')
    if (b2.kind !== 'ready') return
    expect(b2.source).toBeUndefined()
    expect(storyParams(b2.url).get('h')).toBe('A day for starting and planning.')
  })

  it('아침: 다른 날짜·KO·반려·IG 보류 초안의 후크는 쓰지 않는다', () => {
    h.drafts = [
      mk('other-day', { date: PLAIN_DAY, hook: 'Yesterday hook.' }),
      mk('ko', { locale: 'ko', hook: 'Korean hook.' }),
      mk('rejected', { status: 'rejected', hook: 'Rejected hook.' }),
      mk('vetoed', { vetoed: { instagram: 'safety_veto' }, hook: 'Vetoed hook.' }),
    ]
    const b = buildStoryFrame('morning', input())
    expect(b.kind === 'ready' && b.source).toBeUndefined()
  })

  it('새 글: 캐러셀이 아직이면 마지막 슬롯 전까지 기다린다', () => {
    const b = buildStoryFrame('newpost', input())
    expect(b).toEqual({ kind: 'wait', code: 'waiting_for_carousel' })
    // 마지막 실행 — 피드에 나간 글이 하나도 없으면 건너뜀.
    expect(buildStoryFrame('newpost', input({ last: true }))).toEqual({
      kind: 'none',
      code: 'no_feed_post',
    })
  })

  it('새 글: 그날 나간 캐러셀의 커버 장 제목·본문 + 그 글의 그림·종이', () => {
    h.drafts = [mk('saju-a', { igPublishedAt: `${DAY}T15:06:00Z` }), carouselDraft(true)]
    const b = buildStoryFrame('newpost', input())
    expect(b.kind).toBe('ready')
    if (b.kind !== 'ready') return
    expect(b.source).toBe('carousel1')
    const p = storyParams(b.url)
    expect(p.get('k')).toBe('newpost')
    expect(p.get('t')).toBe('Korean zodiac · 3 slides')
    expect(p.get('h')).toBe('Three quiet signals for a Wood day')
    expect(p.get('b')).toBe('Small moves, steady pace.')
    expect(p.get('tone')).toBe('night')
    // 그림은 그 글의 그림 그대로(엔진 사실 — inkArt.artFor).
    expect(p.get('a')).toBe(artKeyString(artFor(carouselDraft(true))))
  })

  it('새 글: 캐러셀을 못 기다리는 마지막 실행이면 그날 나간 다른 글(릴스)로', () => {
    h.drafts = [
      mk('reel1', {
        category: 'calendar',
        hook: 'A good week to sort the paperwork.',
        videoUrl: 'https://blob/v.mp4',
        igPublishedAt: `${DAY}T15:06:00Z`,
        mediaKind: 'reel',
      }),
      carouselDraft(false),
    ]
    expect(buildStoryFrame('newpost', input()).kind).toBe('wait')
    const b = buildStoryFrame('newpost', input({ last: true }))
    expect(b.kind === 'ready' && b.source).toBe('reel1')
    if (b.kind !== 'ready') return
    expect(storyParams(b.url).get('t')).toBe('Saju calendar · New reel')
  })

  // r3 L4 — 정규 띠운세 후크(잘 풀리는 띠 + 조심할 띠)도 스토리 이미지엔 그 글의 그림 띠 하나만.
  it('새 글: 띠운세 후크의 두 번째 띠는 이미지에서 빠진다(기록 texts 도 찍히는 그대로)', () => {
    const base = mk('zod1', {
      category: 'zodiac',
      cardName: 'Ox rising · Tiger caution (Wood day)',
    })
    const art = artFor(base)
    expect(art.kind).toBe('animal')
    if (art.kind !== 'animal') return
    const Main = art.animal[0].toUpperCase() + art.animal.slice(1)
    const Other = art.animal === 'tiger' ? 'Horse' : 'Tiger'
    h.drafts = [
      {
        ...base,
        hook: `${Other}s, pause before you sign. ${Main}-years, today is for asking that favor; ${Other}s rest.`,
        videoUrl: 'https://blob/v.mp4',
        variants: mk('zod1', { igPublishedAt: `${DAY}T15:06:00Z`, mediaKind: 'reel' }).variants,
      },
    ]
    const b = buildStoryFrame('newpost', input({ last: true }))
    expect(b.kind).toBe('ready')
    if (b.kind !== 'ready') return
    const p = storyParams(b.url)
    expect(p.get('h')).toBe(`${Main}-years, today is for asking that favor`)
    expect(b.texts).toContain(`${Main}-years, today is for asking that favor`)
    expect(b.texts.join(' ')).not.toContain(Other)
    // 커버 장 제목이 두 띠면 커버 본문도 그림의 띠 기준으로.
    h.drafts = [
      {
        ...carouselDraft(true),
        slides: [
          {
            kind: 'cover',
            heading: `${Main}-years lead today, ${Other}s wait`,
            body: `${Other}s: rest.`,
          },
          ...SLIDES.slice(1),
        ],
      },
    ]
    const c = buildStoryFrame('newpost', input())
    expect(c.kind).toBe('ready')
    if (c.kind !== 'ready') return
    const cp = storyParams(c.url)
    expect(cp.get('h')).toBe(`${Main}-years lead today`)
    expect(cp.has('b')).toBe(false)
  })

  // r4 — 월요일 12띠 한눈에(week12 all)는 띠를 나열하는 글: 커버 장 제목·본문을 줄이지 않고 za=all.
  it('새 글: 모든 띠 글(월요일 12띠)의 커버 장은 띠 목록 그대로, URL 에 za=all', () => {
    h.drafts = [
      {
        ...carouselDraft(true),
        cardName: "This week's best day for each of the 12 animals (Dec 21-27)",
        series: 'week12',
        seriesSlug: 'all',
        slides: [
          {
            kind: 'cover',
            heading: 'Rats, Oxen, Tigers: your best day is here',
            body: 'Rabbits and Dragons, swipe for yours.',
          },
          ...SLIDES.slice(1),
        ],
      },
    ]
    const b = buildStoryFrame('newpost', input())
    expect(b.kind).toBe('ready')
    if (b.kind !== 'ready') return
    const p = storyParams(b.url)
    expect(p.get('h')).toBe('Rats, Oxen, Tigers: your best day is here')
    expect(p.get('b')).toBe('Rabbits and Dragons, swipe for yours.')
    expect(p.get('za')).toBe('all')
  })

  it('새 글: 발행 마커만 있어도(기록 전) 나간 글로 본다', () => {
    h.drafts = [mk('saju-a')]
    const markers = new Map([['saju-a:instagram', { at: `${DAY}T15:06:00Z` }]])
    const b = buildStoryFrame('newpost', input({ markers }))
    expect(b.kind === 'ready' && b.source).toBe('saju-a')
  })

  it('새 글: 답을 못 들은 게시("게시 중" 표시)는 나간 글로 알리지 않는다', () => {
    h.drafts = [mk('saju-a')]
    const markers = new Map([
      ['saju-a:instagram', { at: `${DAY}T15:06:00Z`, pending: true as const }],
    ])
    const b = buildStoryFrame('newpost', input({ markers }))
    expect(b.kind === 'ready' && b.source === 'saju-a').toBe(false)
  })

  it('타로: 그날 타로 초안의 카드 그림 + 카드 이름 + 후크, 밤 종이, 인장 없음', () => {
    const b = buildStoryFrame('tarot', input())
    expect(b.kind).toBe('ready')
    if (b.kind !== 'ready') return
    const p = storyParams(b.url)
    expect(p.get('a')).toMatch(/^tarot:/)
    expect(p.get('t')).toBe('The Star')
    expect(p.get('h')).toBe('The Star asks for a slow, honest reset.')
    expect(p.get('tone')).toBe('night')
    expect(p.get('g')).toBeNull()
    expect(buildStoryFrame('tarot', input({ drafts: [] }))).toEqual({
      kind: 'none',
      code: 'no_tarot_draft',
    })
  })

  // r6 — 타로 캐러셀·단일·릴스가 그날 피드에 나간 날, 저녁 타로 스토리가 같은 카드(새 글 스토리와 같은 그림)를
  // 또 보였다(12/25 Two of Wands, 12/29 Two of Cups, 12/21·12/31).
  it('타로: 그날 IG 피드에 나간 카드(정·역 무관)는 저녁 스토리에 다시 쓰지 않는다 — 다른 카드가 없으면 건너뜀', () => {
    const angleB = (o: Parameters<typeof mk>[1] = {}) =>
      mk('tarot-b', {
        category: 'tarot',
        angle: 'B',
        cardName: 'The Star',
        hook: 'The Star: one honest reset tonight.',
        ...o,
      })
    for (const mediaKind of ['carousel', 'image', 'reel'] as const) {
      const fed = mk('tarot1', {
        category: 'tarot',
        cardName: 'The Star',
        hook: 'The Star asks for a slow, honest reset.',
        igPublishedAt: `${DAY}T19:06:00.000Z`,
        mediaKind,
      })
      const drafts = [fed, angleB()]
      expect(buildStoryFrame('tarot', input({ drafts })), mediaKind).toEqual({
        kind: 'none',
        code: 'tarot_card_on_feed',
      })
      // 역방향 초안도 같은 그림이다.
      expect(
        buildStoryFrame('tarot', input({ drafts: [fed, angleB({ isReversed: true })] })).kind
      ).toBe('none')
    }
    // 발행 마커만 있어도(기록 전) 나간 글이다.
    const marked = buildStoryFrame(
      'tarot',
      input({
        drafts: [tarotDraft(), angleB()],
        markers: new Map([['tarot1:instagram', { at: `${DAY}T19:06:00Z` }]]),
      })
    )
    expect(marked).toEqual({ kind: 'none', code: 'tarot_card_on_feed' })
    // 피드에 아직 안 나갔으면 그대로(각도 A 먼저).
    const notYet = buildStoryFrame('tarot', input({ drafts: [angleB(), tarotDraft()] }))
    expect(notYet.kind === 'ready' && notYet.source).toBe('tarot1')
  })

  it('타로: 다른 카드의 타로 초안이 있으면 그 카드로 — 같은 입력이면 늘 같은 선택', () => {
    const fed = mk('tarot1', {
      category: 'tarot',
      cardName: 'Two of Wands',
      hook: 'Two of Wands: a calm look at future planning.',
      igPublishedAt: `${DAY}T19:06:00.000Z`,
      mediaKind: 'carousel',
    })
    const other = mk('tarot2', {
      category: 'tarot',
      angle: 'B',
      cardName: 'The Star',
      hook: 'The Star asks for a slow, honest reset.',
    })
    const a = buildStoryFrame('tarot', input({ drafts: [fed, other] }))
    const b = buildStoryFrame('tarot', input({ drafts: [other, fed] }))
    expect(a.kind).toBe('ready')
    expect(b).toEqual(a)
    if (a.kind !== 'ready') return
    expect(a.source).toBe('tarot2')
    expect(storyParams(a.url).get('t')).toBe('The Star')
    expect(storyParams(a.url).get('a')).toBe(tarotArtKey('The Star'))
  })
})

/* ---------- 공휴일 ---------- */

describe('holiday days — no "careful" framing, no night paper', () => {
  beforeEach(() => {
    expect(holidayNameEn(HOLIDAY)).not.toBeNull()
  })
  const input = (drafts: SocialPostDraft[], last = false) => ({
    date: HOLIDAY,
    drafts,
    markers: new Map(),
    last,
  })

  it('아침: "careful day" 후크는 쓰지 않고 공휴일 타이밍 표(Deciding · Finishing)로', () => {
    const drafts = [
      mk('saju-a', { date: HOLIDAY, hook: 'Today is a careful day for Dog-year people.' }),
    ]
    const b = buildStoryFrame('morning', input(drafts))
    expect(b.kind).toBe('ready')
    if (b.kind !== 'ready') return
    const p = storyParams(b.url)
    expect(p.get('t')).toBe('Today is a Metal Dragon day')
    expect(p.get('li')).toBe('Good for:Deciding|Finishing')
    expect(p.get('h')).toBe('A day for deciding and finishing.')
    expect(p.get('tone')).toBe('day')
    for (const t of b.texts) {
      expect(t).not.toMatch(/careful|cutting ties|avoid|bad day/i)
      expect(textProblem(t, { onHoliday: true })).toBeNull()
    }
  })

  it('타로·새 글 프레임은 공휴일에 밤 종이를 쓰지 않는다', () => {
    const tarot = buildStoryFrame('tarot', input([tarotDraft(HOLIDAY)]))
    expect(tarot.kind === 'ready' && storyParams(tarot.url).get('tone')).toBe('day')
    const post = buildStoryFrame('newpost', input([carouselDraft(true, HOLIDAY)]))
    expect(post.kind === 'ready' && storyParams(post.url).get('tone')).toBe('day')
  })

  it('크리스마스 당일도 같은 규칙 — 모든 프레임 문구가 공휴일 검사를 지난다', () => {
    const date = '2026-12-25'
    expect(storyFramesForDate(date, 2)).toEqual(['morning', 'newpost', 'tarot'])
    const drafts = [
      mk('saju-a', { date, hook: 'Christmas is a careful day for Rooster-year people.' }),
      carouselDraft(true, date),
      tarotDraft(date),
    ]
    for (const f of ['morning', 'newpost', 'tarot'] as const) {
      const b = buildStoryFrame(f, { date, drafts, markers: new Map(), last: true })
      expect(b.kind).toBe('ready')
      if (b.kind !== 'ready') continue
      expect(storyParams(b.url).get('tone')).not.toBe('night')
      for (const t of b.texts) {
        expect(t).not.toMatch(/careful/i)
        expect(textProblem(t, { onHoliday: true })).toBeNull()
      }
    }
  })
})

/* ---------- 실행: 게시·멱등·실패 격리 ---------- */

describe('runIgStories', () => {
  it('아침 슬롯: STORIES 컨테이너(사이트 절대 URL의 s=story JPEG) → 게시 → 상태 기록, 클레임 유지', async () => {
    const r = await run('2026-12-17T13:05:00Z')
    expect(r).toEqual({
      status: 'ran',
      published: 1,
      frames: [{ frame: 'morning', result: 'published', id: 'STORY_C1' }],
    })
    expect(containers()).toHaveLength(1)
    expect(containers()[0].params.media_type).toBe('STORIES')
    expect(containers()[0].params.image_url).toMatch(
      /^https:\/\/destinypal\.com\/api\/social\/card\?.*s=story/
    )
    expect(containers()[0].params.caption).toBeUndefined()
    expect(h.store.get(storyStateKey(DAY, 'morning'))).toMatchObject({
      status: 'published',
      id: 'STORY_C1',
      attempts: 1,
      source: 'saju-a',
    })
    expect(h.store.has(storyClaimKey(DAY, 'morning'))).toBe(true)

    // 같은 슬롯의 다음 크론(15:05) — 이미 끝남, Meta 호출 없음.
    const again = await run('2026-12-17T15:05:00Z')
    expect(again.frames).toEqual([{ frame: 'morning', result: 'done', code: 'published' }])
    expect(calls).toHaveLength(2)
  })

  it('겹친 크론 실행(동시 3개)에도 프레임당 한 번만 올린다', async () => {
    h.fetchDelayMs = 5
    const rs = await Promise.all([
      run('2026-12-17T13:05:00Z'),
      run('2026-12-17T13:05:00Z'),
      run('2026-12-17T13:05:00Z'),
    ])
    expect(containers()).toHaveLength(1)
    expect(publishes()).toHaveLength(1)
    const results = rs.flatMap((r) => r.frames.map((f) => f.result)).sort()
    expect(results.filter((x) => x === 'published')).toHaveLength(1)
    expect(results.every((x) => ['published', 'locked', 'done'].includes(x))).toBe(true)
  })

  it('상태 기록이 사라져도(클레임만 남음) 다시 올리지 않는다', async () => {
    await run('2026-12-17T13:05:00Z')
    h.store.delete(storyStateKey(DAY, 'morning'))
    const r = await run('2026-12-17T15:05:00Z')
    expect(r.frames).toEqual([{ frame: 'morning', result: 'locked' }])
    expect(publishes()).toHaveLength(1)
  })

  it('확정 실패: 코드 기록 + 클레임 해제 → 다음 슬롯이 재시도, 최대 2번', async () => {
    responder = () => json({ error: { message: 'no', code: 10, error_subcode: 2207050 } }, 400)
    const r1 = await run('2026-12-17T13:05:00Z')
    expect(r1.frames).toEqual([
      { frame: 'morning', result: 'failed', code: 'container_400_m10_2207050' },
    ])
    expect(h.store.get(storyStateKey(DAY, 'morning'))).toMatchObject({
      status: 'failed',
      attempts: 1,
      code: 'container_400_m10_2207050',
    })
    expect(h.store.has(storyClaimKey(DAY, 'morning'))).toBe(false)

    const r2 = await run('2026-12-17T15:05:00Z')
    expect(r2.frames[0].result).toBe('failed')
    expect(h.store.get(storyStateKey(DAY, 'morning'))).toMatchObject({
      attempts: MAX_STORY_ATTEMPTS,
    })

    // 시도를 다 썼다 — 마지막 슬롯에서도 더 부르지 않는다.
    const before = calls.length
    const r3 = await run('2026-12-17T17:05:00Z')
    expect(r3.frames).toEqual([{ frame: 'morning', result: 'done', code: 'failed' }])
    expect(calls.length).toBe(before)
  })

  it('한 번 실패 뒤 다음 슬롯에서 성공하면 published(시도 2)', async () => {
    let n = 0
    responder = (c) => {
      n += 1
      // 첫 실행: 새 버전도 이전 버전도 거절.
      if (n <= 2) return json({ error: { code: 1 } }, 400)
      return c.url.endsWith('/media_publish') ? json({ id: 'S2' }) : json({ id: 'C2' })
    }
    await run('2026-12-17T13:05:00Z')
    const r = await run('2026-12-17T15:05:00Z')
    expect(r.frames).toEqual([{ frame: 'morning', result: 'published', id: 'S2' }])
    expect(h.store.get(storyStateKey(DAY, 'morning'))).toMatchObject({
      status: 'published',
      attempts: 2,
    })
  })

  it('결과 불명(게시 단계 5xx): 기록 + 클레임 유지 — 자동 재시도 없음', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    responder = (c) =>
      c.url.endsWith('/media_publish') ? json({ error: { code: 2 } }, 502) : json({ id: 'C1' })
    const p = run('2026-12-17T13:05:00Z')
    await vi.advanceTimersByTimeAsync(20_000)
    const r = await p
    vi.useRealTimers()
    expect(r.frames).toEqual([{ frame: 'morning', result: 'uncertain', code: 'publish_502_m2' }])
    expect(h.store.has(storyClaimKey(DAY, 'morning'))).toBe(true)
    const before = calls.length
    const again = await run('2026-12-17T15:05:00Z')
    expect(again.frames).toEqual([{ frame: 'morning', result: 'done', code: 'uncertain' }])
    expect(calls.length).toBe(before)
  })

  it('미준비(9007) 응답은 같은 실행 안에서 백오프 재시도 후 게시', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    let pub = 0
    responder = (c) => {
      if (!c.url.endsWith('/media_publish')) return json({ id: 'C1' })
      pub += 1
      return pub === 1 ? json({ error: { code: 9007 } }, 400) : json({ id: 'S1' })
    }
    const p = run('2026-12-17T13:05:00Z')
    await vi.advanceTimersByTimeAsync(2_000)
    const r = await p
    vi.useRealTimers()
    expect(r.frames).toEqual([{ frame: 'morning', result: 'published', id: 'S1' }])
    expect(pub).toBe(2)
  })

  it('Redis 가 없으면(SETNX null) 올리지 않는다 — 중복보다 한 장 쉰다', async () => {
    h.setNxNull = true
    const r = await run('2026-12-17T13:05:00Z')
    expect(r.frames).toEqual([{ frame: 'morning', result: 'no_lock' }])
    expect(calls).toHaveLength(0)
  })

  it('상태를 읽지 못하면 올리지 않는다', async () => {
    h.readError = true
    const r = await run('2026-12-17T13:05:00Z')
    expect(r.frames).toEqual([{ frame: 'morning', result: 'state_unreadable' }])
    expect(calls).toHaveLength(0)
  })

  it('킬스위치 · 하루 0장 · IG 미설정이면 초안도 읽지 않는다', async () => {
    process.env.SOCIAL_IG_STORIES = 'off'
    expect((await run('2026-12-17T13:05:00Z')).status).toBe('off')
    delete process.env.SOCIAL_IG_STORIES
    process.env.SOCIAL_IG_STORIES_PER_DAY = '0'
    expect((await run('2026-12-17T13:05:00Z')).status).toBe('none_planned')
    delete process.env.SOCIAL_IG_STORIES_PER_DAY
    delete process.env.IG_USER_ID
    expect((await run('2026-12-17T13:05:00Z')).status).toBe('not_configured')
    expect(getDrafts).not.toHaveBeenCalled()
    expect(calls).toHaveLength(0)
  })

  it('IG 정지면 올리지 않고, 실행 도중 정지도 게시 직전에 막는다(클레임 해제)', async () => {
    vi.mocked(isPaused).mockResolvedValueOnce({ paused: true, by: 'instagram', until: null })
    expect((await run('2026-12-17T13:05:00Z')).status).toBe('paused')
    vi.mocked(isPaused)
      .mockResolvedValueOnce({ paused: false, by: null, until: null })
      .mockResolvedValueOnce({ paused: true, by: 'all', until: null })
    const r = await run('2026-12-17T13:05:00Z')
    expect(r.frames).toEqual([{ frame: 'morning', result: 'paused' }])
    expect(h.store.has(storyClaimKey(DAY, 'morning'))).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('마감이 지났으면 새 게시를 시작하지 않는다', async () => {
    const r = await run('2026-12-17T13:05:00Z', Date.now() - 1)
    expect(r.frames).toEqual([{ frame: 'morning', result: 'later' }])
    expect(calls).toHaveLength(0)
  })

  it('새 글: 캐러셀을 기다리다 마지막 실행에 올릴 것이 없으면 건너뜀으로 남긴다', async () => {
    expect((await run('2026-12-17T19:05:00Z')).frames).toEqual([
      { frame: 'newpost', result: 'waiting', code: 'waiting_for_carousel' },
    ])
    expect(h.store.has(storyStateKey(DAY, 'newpost'))).toBe(false)
    const r = await run('2026-12-17T23:05:00Z')
    expect(r.frames).toEqual([{ frame: 'newpost', result: 'skipped', code: 'no_feed_post' }])
    expect(h.store.get(storyStateKey(DAY, 'newpost'))).toMatchObject({ status: 'skipped' })
    expect(calls).toHaveLength(0)
  })

  it('새 글: 캐러셀이 나간 뒤면 그 커버로 올린다', async () => {
    h.drafts = [carouselDraft(true), tarotDraft()]
    const r = await run('2026-12-17T21:05:00Z')
    expect(r.frames).toEqual([expect.objectContaining({ frame: 'newpost', result: 'published' })])
    const url = containers()[0].params.image_url
    expect(storyParams(url).get('k')).toBe('newpost')
  })

  it('실패 격리: 초안 읽기·Meta 예외에도 throw 하지 않는다', async () => {
    vi.mocked(getDrafts).mockRejectedValueOnce(new Error('redis down'))
    await expect(run('2026-12-17T13:05:00Z')).resolves.toEqual({
      status: 'error',
      published: 0,
      frames: [],
    })
    responder = () => {
      throw new TypeError('fetch failed')
    }
    const r = await run('2026-12-17T13:05:00Z')
    expect(r.status).toBe('ran')
    expect(r.frames).toEqual([{ frame: 'morning', result: 'failed', code: 'container_network' }])
    expect(h.store.has(storyClaimKey(DAY, 'morning'))).toBe(false)
  })
})

/* ---------- 어드민 상태 ---------- */

describe('readStoryStatus', () => {
  it('계획·게시·실패 수 + 마지막 오류 코드 + 프레임별 상태', async () => {
    h.store.set(storyStateKey(DAY, 'morning'), {
      status: 'published',
      at: `${DAY}T13:06:00.000Z`,
      attempts: 1,
      id: 'S1',
    })
    h.store.set(storyStateKey(DAY, 'newpost'), {
      status: 'failed',
      at: `${DAY}T19:06:00.000Z`,
      attempts: 1,
      code: 'container_400_m10',
    })
    const s = await readStoryStatus(DAY, at('2026-12-17T20:00:00Z'))
    expect(s).toMatchObject({
      enabled: true,
      configured: true,
      perDay: 2,
      readable: true,
      planned: 3,
      published: 1,
      failed: 1,
      lastErrorCode: 'container_400_m10',
    })
    expect(s.frames).toEqual([
      expect.objectContaining({ frame: 'morning', status: 'published' }),
      expect.objectContaining({ frame: 'newpost', status: 'failed', retrying: true }),
      { frame: 'tarot', status: 'planned' },
    ])
  })

  it('슬롯이 지났는데 기록이 없으면 missed, 타로 없는 날은 2장 계획', async () => {
    const s = await readStoryStatus(PLAIN_DAY, at('2026-12-17T03:05:00Z'))
    expect(s.planned).toBe(2)
    expect(s.frames.map((f) => f.status)).toEqual(['missed', 'missed'])
  })

  it('Redis 를 읽지 못하면 readable=false, 계획만', async () => {
    h.readError = true
    const s = await readStoryStatus(DAY, at('2026-12-17T13:00:00Z'))
    expect(s.readable).toBe(false)
    expect(s.published).toBe(0)
    expect(s.frames.map((f) => f.status)).toEqual(['planned', 'planned', 'planned'])
  })

  it('꺼져 있거나 IG 키가 없으면 계획 0', async () => {
    process.env.SOCIAL_IG_STORIES = 'off'
    const s = await readStoryStatus(DAY, at('2026-12-17T13:00:00Z'))
    expect(s).toMatchObject({ enabled: false, planned: 0, frames: [] })
    delete process.env.SOCIAL_IG_STORIES
    delete process.env.IG_ACCESS_TOKEN
    const t = await readStoryStatus(DAY, at('2026-12-17T13:00:00Z'))
    expect(t).toMatchObject({ enabled: true, configured: false, planned: 0, frames: [] })
  })

  // r3 — SOCIAL_AUTO_PUBLISH 가 꺼지면 발행 크론이 auto_publish_off 로 스토리 전에 끝난다.
  it('SOCIAL_AUTO_PUBLISH 가 꺼져 있으면 스토리도 꺼짐(예정·놓침 아님)', async () => {
    h.store.set(storyStateKey(DAY, 'morning'), {
      status: 'failed',
      at: `${DAY}T13:06:00.000Z`,
      attempts: 1,
      code: 'container_400_m10',
    })
    for (const v of [undefined, '', 'ko', 'off']) {
      if (v === undefined) delete process.env.SOCIAL_AUTO_PUBLISH
      else process.env.SOCIAL_AUTO_PUBLISH = v
      for (const when of ['2026-12-17T14:00:00Z', '2026-12-18T03:30:00Z']) {
        const s = await readStoryStatus(DAY, at(when))
        expect(s, `${v} @ ${when}`).toMatchObject({
          enabled: true,
          configured: true,
          autoPublish: false,
          planned: 0,
          published: 0,
          failed: 0,
          frames: [],
        })
      }
    }
    process.env.SOCIAL_AUTO_PUBLISH = 'en'
    expect((await readStoryStatus(DAY, at('2026-12-17T14:00:00Z'))).autoPublish).toBe(true)
  })

  it('재시도 예정은 슬롯 창에 아직 돌 크론이 남았을 때만', async () => {
    // 아침 창 13·15·17 UTC. 15:06 실패 → 17:05 크론이 다시 시도한다.
    h.store.set(storyStateKey(DAY, 'morning'), {
      status: 'failed',
      at: `${DAY}T15:06:00.000Z`,
      attempts: 1,
      code: 'container_400_m10',
    })
    const before17 = await readStoryStatus(DAY, at('2026-12-17T16:30:00Z'))
    expect(before17.frames[0]).toMatchObject({ frame: 'morning', status: 'failed', retrying: true })
    // 17:30 — 마지막 크론(17:05)이 이미 지났다: 실패로 끝.
    const after17 = await readStoryStatus(DAY, at('2026-12-17T17:30:00Z'))
    expect(after17.frames[0]).toMatchObject({ frame: 'morning', status: 'failed' })
    expect(after17.frames[0].retrying).toBeUndefined()
    // 마지막 크론(17:06)에서 실패했으면 17:08 에 봐도 남은 크론이 없다.
    h.store.set(storyStateKey(DAY, 'morning'), {
      status: 'failed',
      at: `${DAY}T17:06:00.000Z`,
      attempts: 1,
      code: 'container_400_m10',
    })
    const at1708 = await readStoryStatus(DAY, at('2026-12-17T17:08:00Z'))
    expect(at1708.frames[0].retrying).toBeUndefined()
    // 기록 없는 프레임: 창의 마지막 크론이 지나면 놓침(18:00 을 기다리지 않는다).
    h.store.clear()
    const noRecord = await readStoryStatus(DAY, at('2026-12-17T17:30:00Z'))
    expect(noRecord.frames.map((f) => f.status)).toEqual(['missed', 'planned', 'planned'])
  })

  it('storyRunAhead — 창 안의 남은 크론 실행(:05 + 10분 여유)과 마지막 시도 시각', () => {
    expect(storyRunAhead('morning', at('2026-12-17T12:00:00Z'))).toBe(true)
    expect(storyRunAhead('morning', at('2026-12-17T17:14:00Z'))).toBe(true)
    expect(storyRunAhead('morning', at('2026-12-17T17:16:00Z'))).toBe(false)
    expect(storyRunAhead('morning', at('2026-12-17T16:00:00Z'), '2026-12-17T17:06:00Z')).toBe(false)
    expect(storyRunAhead('newpost', at('2026-12-17T20:00:00Z'), '2026-12-17T19:06:00Z')).toBe(true)
    // 타로 창 01·03 UTC 는 같은 ET 하루의 저녁(다음 UTC 날짜).
    expect(storyRunAhead('tarot', at('2026-12-17T23:30:00Z'))).toBe(true)
    expect(storyRunAhead('tarot', at('2026-12-18T02:00:00Z'), '2026-12-18T01:06:00Z')).toBe(true)
    expect(storyRunAhead('tarot', at('2026-12-18T03:30:00Z'))).toBe(false)
  })

  it('r5: 04 UTC in winter (EST) is 23:xx of the ending ET day — every frame is over, not planned', async () => {
    // 2026-12-18 04:30Z = 2026-12-17 23:30 ET. 전에는 04 UTC 를 하루 첫 시간으로 읽어 전부 '예정'이었다.
    expect(storyRunAhead('morning', at('2026-12-18T04:30:00Z'))).toBe(false)
    expect(storyRunAhead('newpost', at('2026-12-18T04:30:00Z'))).toBe(false)
    expect(storyRunAhead('tarot', at('2026-12-18T04:30:00Z'))).toBe(false)
    const s = await readStoryStatus(DAY, at('2026-12-18T04:30:00Z'))
    expect(s.frames.map((f) => f.status)).toEqual(['missed', 'missed', 'missed'])
    h.store.set(storyStateKey(DAY, 'newpost'), {
      status: 'failed',
      at: '2026-12-17T23:05:00Z',
      attempts: 1,
      code: 'container_400_m10',
    })
    const failed = await readStoryStatus(DAY, at('2026-12-18T04:30:00Z'))
    expect(failed.frames[1]).toMatchObject({ frame: 'newpost', status: 'failed' })
    expect(failed.frames[1].retrying).toBeUndefined()
    // 여름(EDT)엔 04 UTC 가 다음 ET 하루의 자정 — 그 날은 전부 앞에 있다.
    expect(storyRunAhead('morning', at('2026-07-17T04:30:00Z'))).toBe(true)
    // 날짜를 주면 지난 날·다음 날도 바로 안다.
    expect(storyRunAhead('morning', at('2026-12-17T14:00:00Z'), undefined, '2026-12-16')).toBe(
      false
    )
    expect(storyRunAhead('tarot', at('2026-12-17T14:00:00Z'), undefined, '2026-12-18')).toBe(true)
  })
})
