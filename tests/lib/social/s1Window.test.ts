// tests/lib/social/s1Window.test.ts
//
// 소셜 S1 — 2026-12-18 ~ 2027-02-08 을 주입한 시계로 하루씩 돈다(Graph API 는 fetch mock, Redis 는 메모리
// mock, LLM 없음):
//   · 월요일 12띠 목록이 y2027 창 안에서도 나간다(12/21 · 12/28 · 1/4 · 1/11 · 1/18 · 1/25 · 2/1 · 2/8) —
//     y2027 글이 그날 첫 Threads 글(셀프 링크 /korean-zodiac/<동물>), 일진 가족 상한(하루 2)과 반복 방지는 그대로.
//   · 입춘 카운트다운 스토리는 12/26 ~ 2/3 매일 한 장(2/3 은 "Tonight", 입춘 순간 전), 2/3 뒤엔 없다.
//     하루 스토리는 언제나 상한(3) 이하.
//   · 주간 스토리는 "THIS WEEK" 머리말.
//   · y2027 창 월요일 IG — judge 점수와 무관하게 12띠 목록이 캐러셀, y2027 은 단일 카드, 그날 새 글 스토리는
//     목록("THIS WEEK"). y2027 초안이 없는 월요일엔 목록이 첫 Threads 글(셀프 링크 /fortune).
//   · 은퇴한 캘린더 각도(k1 계약 · k4 돈)는 어느 날에도, 배포 전에 저장된 계획으로도 나오지 않는다.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { SocialPostDraft, SocialVariant } from '@/lib/social/types'

const h = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  byDate: {} as Record<string, unknown[]>,
}))

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/igToken', () => ({ getIgAccessToken: vi.fn(async () => 'tok-secret') }))
vi.mock('@/lib/cache/redis-cache', () => {
  const clone = (v: unknown) => (v === undefined ? null : JSON.parse(JSON.stringify(v)))
  return {
    cacheSetNx: vi.fn(async (k: string, v: string) => {
      if (h.store.has(k)) return false
      h.store.set(k, v)
      return true
    }),
    cacheDelIfValue: vi.fn(async (k: string, v: string) => {
      if (h.store.get(k) !== v) return false
      h.store.delete(k)
      return true
    }),
    cacheGetManyResult: vi.fn(async (keys: string[]) => ({
      hit: true,
      data: keys.map((k) => (h.store.has(k) ? clone(h.store.get(k)) : null)),
    })),
    cacheGetResult: vi.fn(async (k: string) =>
      h.store.has(k) ? { hit: true, data: clone(h.store.get(k)) } : { hit: false, data: null }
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
  getDrafts: vi.fn(async (date: string) => h.byDate[date] ?? []),
  publishMarkerKey: (id: string, p: string) => `social:published:${id}:${p}`,
}))
vi.mock('@/lib/social/pause', () => ({
  isPaused: vi.fn(async () => ({ paused: false, by: null, until: null })),
}))

import { dailySlots, subjectFor } from '@/lib/social/generateDrafts'
import {
  IG_STORIES_HARD_CAP,
  IG_STORY_SLOT_HOURS_UTC,
  PLATFORM_SLOT_HOURS_UTC,
  PUBLISH_SLOT_HOURS_UTC,
  pickNextPlatformDraft,
  platformDailyLimit,
  storyFramesForDate,
} from '@/lib/social/schedule'
import {
  COUNTDOWN_STORY_COPY,
  WEEK_STORY_KICKER,
  buildStoryFrame,
  runIgStories,
  storyStateKey,
} from '@/lib/social/stories'
import {
  addDays,
  extraSeriesFor,
  ipchunCountdownDays,
  ipchunZoneTimes,
  seriesTopic,
  seriesTopicFor,
  seriesYearFacts,
} from '@/lib/social/series'
import { pickFirstThreadsPost, selfLinkTarget } from '@/lib/social/selfLinkReply'
import {
  ACTIVE_CALENDAR_ANGLES,
  CALENDAR_ANGLES,
  activeCalendarAngleIndex,
  sanitizeTopicPlan,
  topicIdOf,
} from '@/lib/social/topicPlan'
import { DAY_PILLAR_FAMILY } from '@/lib/social/repeatGuard'
import { draftCategory } from '@/lib/social/types'
import { textProblem } from '@/lib/social/visualText'
import { planDayTones, selectVisualTargets } from '@/lib/social/visuals'
import {
  STORY_COUNTDOWN_CTA,
  STORY_COUNTDOWN_CTA_NO_2027,
  inkCardFromQuery,
} from '@/lib/social/cardDesign/ink/request'
import { computeDayPillarIndices } from '@/lib/saju/dayPillar'

const FIRST = '2026-12-18'
const LAST = '2027-02-08'

function windowDates(): string[] {
  const out: string[] = []
  for (let d = FIRST; d <= LAST; d = addDays(d, 1)) out.push(d)
  return out
}

const isMonday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay() === 1

const originalEnv = process.env

beforeEach(() => {
  vi.clearAllMocks()
  h.store.clear()
  h.byDate = {}
  process.env = {
    ...originalEnv,
    IG_USER_ID: '1784',
    IG_ACCESS_TOKEN: 'env-token',
    NEXT_PUBLIC_BASE_URL: 'https://destinypal.com',
    SOCIAL_AUTO_PUBLISH: 'en',
    // 오너 설정 — 하루 스토리 2(+ 저녁 한 장).
    SOCIAL_IG_STORIES_PER_DAY: '2',
  }
  delete process.env.SOCIAL_SERIES
  delete process.env.SOCIAL_IG_STORIES
  delete process.env.SOCIAL_REPEAT_GUARD
  delete process.env.YEAR_REPORT_2027
})

afterEach(() => {
  process.env = originalEnv
  vi.unstubAllGlobals()
})

/* ===================== 1. 월요일 12띠 목록 ===================== */

describe('Monday all-animal list keeps running inside the y2027 window', () => {
  it('list slot on every Monday Dec 21 - Feb 8; inside the window it comes after the y2027 slot', () => {
    const listDays: string[] = []
    for (const d of windowDates()) {
      const series = dailySlots(d)
        .filter((s) => s.series)
        .map((s) => s.series)
      const topics = series.map((s) => seriesTopicFor(d, s!))
      const list = topics.findIndex((t) => t?.series === 'week12' && t.slug === 'all')
      if (list >= 0) listDays.push(d)
      if (d >= '2026-12-26' && d <= '2027-02-06') {
        // y2027 글이 언제나 첫 시리즈 슬롯.
        expect(series[0]).toBe('y2027')
        expect(topics[0]).toEqual(seriesTopic(d))
        expect(series).toEqual(isMonday(d) ? ['y2027', 'week12'] : ['y2027'])
        expect(extraSeriesFor(d)).toBe(isMonday(d) ? 'week12' : null)
      } else {
        expect(series).toEqual(['week12'])
        expect(extraSeriesFor(d)).toBeNull()
      }
    }
    expect(listDays).toEqual([
      '2026-12-21',
      '2026-12-28',
      '2027-01-04',
      '2027-01-11',
      '2027-01-18',
      '2027-01-25',
      '2027-02-01',
      '2027-02-08',
    ])
  })

  it('the window-Monday list is the same "this week" all-animal topic as outside the window', () => {
    const t = seriesTopicFor('2026-12-28', 'week12')!
    expect(t.slug).toBe('all')
    expect(t.subject.nameEn).toBe("This week's best day for each of the 12 animals (Dec 28-Jan 3)")
    expect(t.subject.keywordsEn.slice(0, 4).join(' · ')).toMatch(/Rat: \w{3} \w{3} \d+/)
    // 슬롯 키가 겹치지 않는다(y2027 · week12 각각 하나).
    const keys = dailySlots('2026-12-28').map((s) => s.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.slice(0, 2)).toEqual(['zodiac:A:s-y2027', 'zodiac:A:s-week12'])
    // 그날 열리지 않는 시리즈는 소재가 없다.
    expect(seriesTopicFor('2026-12-29', 'week12')).toBeNull()
    expect(seriesTopicFor('2026-12-21', 'y2027')).toBeNull()
  })

  it('SOCIAL_SERIES=off removes both series slots', () => {
    process.env.SOCIAL_SERIES = 'off'
    expect(dailySlots('2026-12-28').some((s) => s.series)).toBe(false)
    expect(dailySlots('2026-12-28')).toHaveLength(12)
  })
})

/* ===================== 2. Threads 하루 — 순서 · 가족 상한 · 셀프 링크 ===================== */

function variant(platform: SocialVariant['platform'], text: string): SocialVariant {
  return { platform, caption: text, hashtags: [] }
}

function mk(
  date: string,
  id: string,
  category: SocialPostDraft['category'],
  angle: 'A' | 'B',
  hook: string,
  extra: Partial<SocialPostDraft> = {}
): SocialPostDraft {
  return {
    id,
    date,
    locale: 'en',
    category,
    cardName: `${id} subject`,
    cardImage: '/api/social/card?v=saju',
    isReversed: false,
    hook,
    variants: [variant('threads', `${hook}\nMore on ${id}.`), variant('instagram', hook)],
    status: 'pending',
    createdAt: `${date}T09:00:00Z`,
    updatedAt: `${date}T09:00:00Z`,
    angle,
    ...extra,
  }
}

/** 하루 초안 — 시리즈 + 정규 12 슬롯, 문구는 서로 겹치지 않게(반복 방지는 켜 둔 채). */
function threadsDay(date: string): SocialPostDraft[] {
  // 반복 방지가 같은 날 글끼리도 보므로 후크마다 다른 낱말만 쓴다.
  const words: Record<string, string[]> = {
    tarot: ['Lanterns flicker over quiet copper kettles', 'Velvet curtains hide a patient owl'],
    saju: ['Riverbank stones warm slowly', 'Orchard ladders lean against autumn walls'],
    astrology: ['Telescopes squint toward distant harbors', 'Compass needles wobble near magnets'],
    compatibility: ['Duets need two different tempos', 'Bridges carry traffic both directions'],
    calendar: ['Almanac margins collect pencil notes', 'Ledger columns balance neatly'],
    zodiac: ['Meadow grass bends under morning dew', 'Summit trails reward careful boots'],
  }
  const out: SocialPostDraft[] = []
  out.push(
    mk(date, 'y27', 'zodiac', 'A', 'Rat-year people meet a pivot year', {
      series: 'y2027',
      seriesSlug: 'rat',
    })
  )
  if (extraSeriesFor(date)) {
    out.push(
      mk(date, 'wk-all', 'zodiac', 'A', 'Twelve animals, each with its kindest weekday', {
        series: 'week12',
        seriesSlug: 'all',
      })
    )
  }
  for (const [c, [a, b]] of Object.entries(words)) {
    out.push(mk(date, `${c}-A`, c as SocialPostDraft['category'], 'A', a))
    out.push(mk(date, `${c}-B`, c as SocialPostDraft['category'], 'B', b))
  }
  return out
}

/** 그날 Threads 를 한도까지 — 고를 때마다 발행 기록을 남긴다(시계는 슬롯 시각으로 주입). */
async function runThreadsDay(date: string): Promise<SocialPostDraft[]> {
  h.byDate[date] = threadsDay(date)
  const picked: SocialPostDraft[] = []
  const limit = platformDailyLimit('threads')
  const next = addDays(date, 1)
  const hours = [...PUBLISH_SLOT_HOURS_UTC]
  for (let i = 0; i < limit; i++) {
    const hour = hours[i % hours.length]
    const now = new Date(`${hour < 5 ? next : date}T${String(hour).padStart(2, '0')}:05:00Z`)
    const d = await pickNextPlatformDraft(date, ['en'], 'threads', now)
    if (!d) break
    picked.push(d)
    const list = h.byDate[date] as SocialPostDraft[]
    h.byDate[date] = list.map((x) =>
      x.id === d.id
        ? {
            ...x,
            variants: x.variants.map((v) =>
              v.platform === 'threads'
                ? {
                    ...v,
                    externalId: `th-${date}-${x.id}`,
                    publishedUrl: `https://threads.net/p/${x.id}`,
                    publishedAt: now.toISOString(),
                  }
                : v
            ),
          }
        : x
    )
  }
  return picked
}

describe('Threads day — the y2027 post stays first, the list second, family cap 2', () => {
  it('every window Monday: y2027, then the list, then non-family posts; self-link goes to the animal', async () => {
    const mondays = windowDates().filter((d) => extraSeriesFor(d))
    expect(mondays).toEqual([
      '2026-12-28',
      '2027-01-04',
      '2027-01-11',
      '2027-01-18',
      '2027-01-25',
      '2027-02-01',
    ])
    for (const date of mondays) {
      const picked = await runThreadsDay(date)
      expect(picked).toHaveLength(6)
      expect(picked[0].id).toBe('y27')
      expect(picked[1].id).toBe('wk-all')
      const family = picked.filter((d) => DAY_PILLAR_FAMILY.has(draftCategory(d)))
      expect(family.map((d) => d.id)).toEqual(['y27', 'wk-all'])
      const first = pickFirstThreadsPost(h.byDate[date] as SocialPostDraft[])
      expect(first?.draft.id).toBe('y27')
      expect(selfLinkTarget(first!.draft).path).toMatch(/^\/korean-zodiac\/[a-z]+$/)
    }
  })

  it('other window days: one series post first and at most two family posts', async () => {
    for (const date of ['2026-12-26', '2026-12-29', '2027-01-20', '2027-02-03', '2027-02-06']) {
      const picked = await runThreadsDay(date)
      expect(picked[0].id).toBe('y27')
      expect(picked.filter((d) => d.series)).toHaveLength(1)
      expect(
        picked.filter((d) => DAY_PILLAR_FAMILY.has(draftCategory(d))).length
      ).toBeLessThanOrEqual(2)
    }
  })

  it('the list respects the family cap: two family posts already out ⇒ it goes behind the rest', async () => {
    const date = '2027-01-11'
    const day = threadsDay(date).map((d) =>
      d.id === 'y27' || d.id === 'saju-A'
        ? {
            ...d,
            variants: d.variants.map((v) =>
              v.platform === 'threads'
                ? {
                    ...v,
                    externalId: `th-${d.id}`,
                    publishedUrl: `https://threads.net/p/${d.id}`,
                    publishedAt: `${date}T12:05:00Z`,
                  }
                : v
            ),
          }
        : d
    )
    h.byDate[date] = day
    const next = await pickNextPlatformDraft(date, ['en'], 'threads', new Date(`${date}T13:05:00Z`))
    expect(next).not.toBeNull()
    expect(DAY_PILLAR_FAMILY.has(draftCategory(next!))).toBe(false)
  })
})

/* ===================== 3. 스토리 — 카운트다운 · 상한 · THIS WEEK ===================== */

type Call = { url: string; params: Record<string, string> }

function stubGraph(calls: Call[]) {
  let seq = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const params = Object.fromEntries(new URLSearchParams(init?.body ? String(init.body) : ''))
      calls.push({ url: String(url), params })
      seq += 1
      const body = String(url).endsWith('/media_publish')
        ? { id: `STORY_${params.creation_id}` }
        : { id: `C${seq}` }
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
  )
}

/** 그날 IG 피드 글 — 월요일은 12띠 목록 캐러셀(주간 글), 다른 날은 사주 이미지. 사주 후크도 하나. */
function storyDay(date: string): SocialPostDraft[] {
  const ig = (d: SocialPostDraft, kind: 'carousel' | 'image', at: string): SocialPostDraft => ({
    ...d,
    variants: d.variants.map((v) =>
      v.platform === 'instagram'
        ? { ...v, externalId: `ig-${d.id}`, publishedAt: at, mediaKind: kind }
        : v
    ),
  })
  const out: SocialPostDraft[] = [
    mk(date, 'saju-A', 'saju', 'A', 'Slow and steady suits today.'),
    mk(date, 'tarot-A', 'tarot', 'A', 'The Star asks for a slow, honest reset.', {
      cardName: 'The Star',
    }),
  ]
  if (isMonday(date)) {
    out.push(
      ig(
        mk(date, 'wk-all', 'zodiac', 'A', 'Each animal gets one easy day this week.', {
          series: 'week12',
          seriesSlug: 'all',
          slides: [
            { kind: 'cover', heading: 'One easy day for each animal', body: 'Find your animal.' },
            { kind: 'detail', heading: 'Rat, Ox, Tiger', body: 'Best days this week.' },
            { kind: 'cta', heading: 'More on our profile' },
          ],
        }),
        'carousel',
        `${date}T19:06:00.000Z`
      )
    )
  } else {
    out.push(
      ig(
        mk(date, 'saju-B', 'saju', 'B', 'Plans made today tend to hold.'),
        'image',
        `${date}T15:06:00.000Z`
      )
    )
  }
  return out
}

describe('Stories over the window — countdown Dec 26 - Feb 3, never over the cap', () => {
  it('runs every publish slot of every day with an injected clock', async () => {
    const calls: Call[] = []
    stubGraph(calls)
    const facts = seriesYearFacts()
    const ipchunMs = Date.parse(facts.ipchunUtc)
    const perDay: Record<string, string[]> = {}
    const countdownImage: Record<string, string> = {}
    const countdownAt: Record<string, number> = {}
    for (const date of windowDates()) {
      h.byDate[date] = storyDay(date)
      for (const hour of PUBLISH_SLOT_HOURS_UTC) {
        const day = hour < 5 ? addDays(date, 1) : date
        const now = new Date(`${day}T${String(hour).padStart(2, '0')}:05:00Z`)
        const before = calls.length
        const r = await runIgStories({ date, now, deadlineMs: Date.now() + 600_000 })
        for (const f of r.frames) {
          if (f.result !== 'published') continue
          ;(perDay[date] ??= []).push(f.frame)
          if (f.frame === 'countdown') {
            const container = calls
              .slice(before)
              .find((c) => c.url.endsWith('/media') && c.params.image_url?.includes('k=countdown'))
            countdownImage[date] = container!.params.image_url
            countdownAt[date] = now.getTime()
          }
        }
      }
    }
    for (const date of windowDates()) {
      const frames = perDay[date] ?? []
      const planned = storyFramesForDate(date)
      // 계획한 프레임이 모두 나갔고, 상한(3)을 넘지 않는다.
      expect(frames.sort()).toEqual([...planned].sort())
      expect(frames.length).toBeLessThanOrEqual(IG_STORIES_HARD_CAP)
      const n = ipchunCountdownDays(date)
      const inWindow = date >= '2026-12-26' && date <= facts.ipchunEtDate
      expect(n !== null).toBe(inWindow)
      expect(frames.includes('countdown')).toBe(inWindow)
      if (inWindow) {
        // 저녁 한 장 — 카운트다운 창에선 타로 스토리가 쉰다.
        expect(frames).not.toContain('tarot')
        const q = new URL(countdownImage[date]).searchParams
        if (n === 0) {
          expect(q.get('h')).toBe(COUNTDOWN_STORY_COPY.tonightHeadline.en)
          // 입춘 순간(8:46pm ET · 5:46pm PT) 전에 올라간다.
          expect(countdownAt[date]).toBeLessThan(ipchunMs)
        } else {
          expect(q.get('h')).toBe(`Days until your Korean new year: ${n}`)
        }
        expect(q.get('li')).toBe('Eastern time:Wed Feb 3|8:46 PM;Pacific time:Wed Feb 3|5:46 PM')
      }
    }
    expect(Object.keys(countdownImage)).toHaveLength(40) // 12/26 ~ 2/3
    expect(ipchunCountdownDays('2026-12-26')).toBe(39)
    expect(ipchunCountdownDays('2027-01-20')).toBe(14)
    expect(ipchunCountdownDays('2027-02-03')).toBe(0)
    for (const after of ['2027-02-04', '2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08']) {
      expect(perDay[after] ?? []).not.toContain('countdown')
      expect(h.store.has(storyStateKey(after, 'countdown'))).toBe(false)
    }
  })

  it('every perDay value keeps the day at or under the cap, and nothing after Feb 3', () => {
    for (const date of windowDates()) {
      for (const n of [0, 1, 2, 3, 5, 99, -1, Number.NaN]) {
        const frames = storyFramesForDate(date, n)
        expect(frames.length).toBeLessThanOrEqual(IG_STORIES_HARD_CAP)
        expect(new Set(frames).size).toBe(frames.length)
        if (date > '2027-02-03') expect(frames).not.toContain('countdown')
      }
      expect(storyFramesForDate(date, 1)).toEqual(['morning'])
      // SOCIAL_SERIES=off 면 카운트다운도 꺼진다.
      expect(storyFramesForDate(date, 2, false)).not.toContain('countdown')
    }
  })

  it('the countdown slot ends before the Ipchun minute on Feb 3 (both coasts)', () => {
    const { first, last } = IG_STORY_SLOT_HOURS_UTC.countdown
    expect(first).toBe(23)
    expect(last).toBe(1)
    // 마지막 실행 01:05 UTC (+ 10분 여유) < 01:46 UTC.
    const lastRun = Date.parse('2027-02-04T01:15:00Z')
    expect(lastRun).toBeLessThan(Date.parse(seriesYearFacts().ipchunUtc))
    expect(ipchunZoneTimes()).toEqual({
      et: { day: 'Wed Feb 3', time: '8:46 PM' },
      pt: { day: 'Wed Feb 3', time: '5:46 PM' },
    })
  })

  it('countdown copy passes the drawn-text checks (holiday rules on New Year and Lunar New Year eve)', () => {
    for (const date of ['2026-12-26', '2026-12-31', '2027-01-01', '2027-01-20', '2027-02-03']) {
      const b = buildStoryFrame('countdown', { date, drafts: [], markers: new Map(), last: true })
      expect(b.kind).toBe('ready')
      if (b.kind !== 'ready') continue
      for (const t of b.texts) {
        expect(textProblem(t, { onHoliday: true })).toBeNull()
        expect(t).not.toMatch(/\byou will\b|\bagree|\bmoney|\bwindfall|\bshare\b|\bcomment\b/i)
      }
      const q = new URL(`https://x${b.url}`).searchParams
      expect(q.get('k')).toBe('countdown')
      expect(q.get('a')).toBe('animal:goat:fire')
      expect(q.get('tone')).toBe('fire')
    }
    const none = buildStoryFrame('countdown', {
      date: '2027-02-04',
      drafts: [],
      markers: new Map(),
      last: true,
    })
    expect(none).toEqual({ kind: 'none', code: 'outside_countdown' })
  })

  it('countdown copy explains Saju once ("Korean astrology (Saju)") and capitalises it', () => {
    const b = buildStoryFrame('countdown', {
      date: '2026-12-26',
      drafts: [],
      markers: new Map(),
      last: true,
    })
    expect(b.kind === 'ready' && b.texts.slice(0, 3)).toEqual([
      'Ipchun, the Saju new year',
      'Days until your Korean new year: 39',
      'In Korean astrology (Saju), 2027 starts at Ipchun, not on Jan 1.',
    ])
    expect(COUNTDOWN_STORY_COPY.tonightBody.en).toBe(
      'The Saju year turns to 2027 at the minute below.'
    )
  })

  it('countdown CTA follows the /2027 preview switch (YEAR_REPORT_2027)', () => {
    const b = buildStoryFrame('countdown', {
      date: '2027-01-20',
      drafts: [],
      markers: new Map(),
      last: true,
    })
    expect(b.kind).toBe('ready')
    if (b.kind !== 'ready') return
    const q = new URL(`https://x${b.url}`).searchParams
    const card = () => {
      const c = inkCardFromQuery(q)
      return { copy: c.copy, cta: (c.element.props as { spec: { cta?: string } }).spec.cta }
    }
    expect(card()).toEqual({ copy: 'sent', cta: STORY_COUNTDOWN_CTA.en })
    process.env.YEAR_REPORT_2027 = 'off'
    expect(card()).toEqual({ copy: 'sent', cta: STORY_COUNTDOWN_CTA_NO_2027.en })
    expect(STORY_COUNTDOWN_CTA_NO_2027.en).toBe('Free reading — link in bio')
  })

  it('the day stories name only what the profile link opens that day', () => {
    const lastLine = (frame: 'morning' | 'tarot', date: string) => {
      const drafts = [
        mk(date, 'card', 'tarot', 'A', 'A slow evening card.', { cardName: 'The Star' }),
      ]
      const b = buildStoryFrame(frame, { date, drafts, markers: new Map(), last: true })
      if (b.kind !== 'ready') throw new Error(`${frame} ${date}: ${b.code}`)
      const c = inkCardFromQuery(new URL(`https://x${b.url}`).searchParams)
      return (c.element.props as { spec: { cta?: string } }).spec.cta
    }
    // GROWTH_MONTH.md: /calendar, our 2027 pages from Dec 26 to Feb 9, then /calendar again
    for (const date of ['2026-12-25', '2027-02-10']) {
      expect(lastLine('morning', date)).toBe('Your day — link in bio')
      expect(lastLine('tarot', date)).toBe('Your day — link in bio')
    }
    for (const date of ['2026-12-26', '2027-01-05', '2027-02-09']) {
      expect(lastLine('morning', date)).toBe('Your 2027 — link in bio')
      expect(lastLine('tarot', date)).toBe('Your 2027 — link in bio')
    }
  })

  it('Monday "THIS WEEK" story: the list post is picked first and gets the THIS WEEK kicker', () => {
    expect(WEEK_STORY_KICKER).toEqual({ ko: '이번 주', en: 'THIS WEEK' })
    const date = '2027-01-04'
    const drafts = storyDay(date)
    // 같은 날 더 늦게 나간 캐러셀이 있어도 12띠 목록이 먼저.
    drafts.push({
      ...mk(date, 'y27', 'zodiac', 'A', 'The Goat year opens on Feb 3.', {
        series: 'y2027',
        seriesSlug: 'rat',
        slides: [
          { kind: 'cover', heading: 'Rat-year people in 2027', body: 'Steady ground.' },
          { kind: 'detail', heading: 'Spring', body: 'Allies show up.' },
        ],
      }),
      variants: [
        variant('threads', 'x'),
        {
          ...variant('instagram', 'The Goat year opens on Feb 3.'),
          externalId: 'ig-y27',
          publishedAt: `${date}T21:06:00.000Z`,
          mediaKind: 'carousel',
        },
      ],
    })
    const b = buildStoryFrame('newpost', { date, drafts, markers: new Map(), last: true })
    expect(b.kind).toBe('ready')
    if (b.kind !== 'ready') return
    expect(b.source).toBe('wk-all')
    expect(new URL(`https://x${b.url}`).searchParams.get('t')).toBe('THIS WEEK')
    expect(b.texts[0]).toBe('THIS WEEK')
    expect(textProblem('THIS WEEK')).toBeNull()
  })
})

/* ===================== 3b. IG 창 월요일 — 목록 캐러셀 · y2027 단일 · THIS WEEK ===================== */

// 서로 겹치는 낱말이 없는 후크 — 반복 방지는 켜 둔 채(같은 날 IG 글끼리도 본다).
const IG_HOOKS = [
  'Lanterns flicker over quiet copper kettles',
  'Velvet curtains hide a patient owl',
  'Riverbank stones warm slowly',
  'Orchard ladders lean against autumn walls',
  'Telescopes squint toward distant harbors',
  'Compass needles wobble near magnets',
  'Duets need two different tempos',
  'Bridges carry traffic both directions',
  'Almanac margins collect pencil notes',
  'Ledger columns balance neatly',
  'Meadow grass bends under morning dew',
  'Summit trails reward careful boots',
  'Rat-year people meet a pivot year',
  'Twelve animals, each with its kindest weekday',
]

/** 그날의 실제 슬롯(dailySlots · subjectFor · seriesTopicFor)으로 만든 초안 — judge.instagram 은 인자로. */
function igDay(date: string, scores: { y2027: number; list: number; other: number }) {
  return dailySlots(date).map((slot, i) => {
    const topic = slot.series ? seriesTopicFor(date, slot.series) : null
    const subject = topic ? topic.subject : subjectFor(slot.category, date)
    const ig =
      topic?.series === 'y2027' ? scores.y2027 : topic?.slug === 'all' ? scores.list : scores.other
    return mk(date, slot.key, slot.category, slot.angle, IG_HOOKS[i % IG_HOOKS.length], {
      cardName: subject.nameEn,
      judge: { threads: 5, instagram: ig, candidates: 3 },
      ...(topic ? { series: topic.series, seriesSlug: topic.slug } : {}),
    })
  })
}

/** 비주얼 대상 선정 → 슬라이드·영상 붙이기 → IG 하루 한도까지 실제 고르기(pickNextPlatformDraft). */
async function runIgDay(date: string, drafts: SocialPostDraft[]) {
  const targets = selectVisualTargets(drafts, { carousels: 1, reels: 1 })
  h.byDate[date] = drafts.map((d) =>
    targets.carouselIds.includes(d.id)
      ? {
          ...d,
          slideImageUrls: ['https://x/1.jpg', 'https://x/2.jpg', 'https://x/3.jpg'],
          slides: [
            { kind: 'cover', heading: 'One easy day for each animal', body: 'Find your animal.' },
            { kind: 'detail', heading: 'Rat, Ox, Tiger', body: 'Best days this week.' },
            { kind: 'cta', heading: 'More on our profile' },
          ],
        }
      : targets.reelIds.includes(d.id)
        ? { ...d, videoUrl: 'https://x/reel.mp4' }
        : d
  ) as SocialPostDraft[]
  const tones = planDayTones({
    drafts: h.byDate[date] as SocialPostDraft[],
    history: [],
    reelIds: new Set(targets.reelIds),
    carouselIds: new Set(targets.carouselIds),
  })
  const published: Array<{ id: string; kind: string }> = []
  for (const hour of PLATFORM_SLOT_HOURS_UTC.instagram) {
    const now = new Date(`${date}T${String(hour).padStart(2, '0')}:05:00Z`)
    const d = await pickNextPlatformDraft(date, ['en'], 'instagram', now)
    if (!d) break
    const kind = d.videoUrl ? 'reel' : (d.slideImageUrls?.length ?? 0) >= 2 ? 'carousel' : 'image'
    published.push({ id: d.id, kind })
    h.byDate[date] = (h.byDate[date] as SocialPostDraft[]).map((x) =>
      x.id === d.id
        ? {
            ...x,
            variants: x.variants.map((v) =>
              v.platform === 'instagram'
                ? {
                    ...v,
                    externalId: `ig-${x.id}`,
                    publishedAt: now.toISOString(),
                    mediaKind: kind,
                  }
                : v
            ),
          }
        : x
    )
  }
  return { targets, tones, published }
}

const LIST_KEY = 'zodiac:A:s-week12'
const Y27_KEY = 'zodiac:A:s-y2027'

describe('Instagram on window Mondays — the list gets the carousel whatever the judge says', () => {
  it('every window Monday, y2027 judged higher: list carousel, y2027 single card, THIS WEEK story', async () => {
    const mondays = windowDates().filter((d) => extraSeriesFor(d))
    expect(mondays).toHaveLength(6)
    for (const date of mondays) {
      h.byDate = {}
      const { targets, tones, published } = await runIgDay(
        date,
        igDay(date, { y2027: 10, list: 1, other: 6 })
      )
      // 캐러셀은 목록(점수 1 < y2027 10), 시리즈 초안은 릴스가 아니다.
      expect(targets.carouselIds).toEqual([LIST_KEY])
      expect(targets.reelIds).toHaveLength(1)
      expect(targets.reelIds).not.toContain(Y27_KEY)
      // IG 하루 3건: 릴스 · 목록 캐러셀 · y2027 단일 카드(다른 단일보다 먼저).
      expect(published).toHaveLength(3)
      expect(published).toContainEqual({ id: LIST_KEY, kind: 'carousel' })
      expect(published).toContainEqual({ id: Y27_KEY, kind: 'image' })
      expect(published.map((p) => p.kind).sort()).toEqual(['carousel', 'image', 'reel'])
      // 종이 계획도 발행 순서대로 y2027 을 단일 맨 앞으로 본다.
      expect(tones.has(Y27_KEY)).toBe(true)
      // 그날 "New on the feed" 스토리 = 목록, 머리말 THIS WEEK.
      const b = buildStoryFrame('newpost', {
        date,
        drafts: h.byDate[date] as SocialPostDraft[],
        markers: new Map(),
        last: true,
      })
      expect(b.kind).toBe('ready')
      if (b.kind !== 'ready') continue
      expect(b.source).toBe(LIST_KEY)
      expect(b.texts[0]).toBe(WEEK_STORY_KICKER.en)
      expect(new URL(`https://x${b.url}`).searchParams.get('t')).toBe('THIS WEEK')
    }
  })

  it('the same outcome when the list is judged higher, and for any y2027 score', async () => {
    const date = '2026-12-28'
    for (const scores of [
      { y2027: 0, list: 10, other: 6 },
      { y2027: 7, list: 7, other: 9 },
      { y2027: 9, list: 0, other: 10 },
    ]) {
      h.byDate = {}
      const { targets, published } = await runIgDay(date, igDay(date, scores))
      expect(targets.carouselIds).toEqual([LIST_KEY])
      expect(targets.reelIds).not.toContain(Y27_KEY)
      expect(published).toContainEqual({ id: LIST_KEY, kind: 'carousel' })
      expect(published).toContainEqual({ id: Y27_KEY, kind: 'image' })
    }
  })

  it('a list the carousel check vetoed: y2027 takes the carousel, the list the single card', async () => {
    const date = '2027-01-04'
    h.byDate = {}
    const drafts = igDay(date, { y2027: 3, list: 9, other: 6 }).map((d) =>
      d.id === LIST_KEY ? { ...d, visualVetoed: { carousel: true } } : d
    ) as SocialPostDraft[]
    const { targets, published } = await runIgDay(date, drafts)
    expect(targets.carouselIds).toEqual([Y27_KEY])
    expect(targets.reelIds).not.toContain(LIST_KEY)
    expect(published).toContainEqual({ id: Y27_KEY, kind: 'carousel' })
    expect(published).toContainEqual({ id: LIST_KEY, kind: 'image' })
    // 목록이 나갔으니 스토리는 여전히 THIS WEEK.
    const b = buildStoryFrame('newpost', {
      date,
      drafts: h.byDate[date] as SocialPostDraft[],
      markers: new Map(),
      last: true,
    })
    expect(b.kind === 'ready' && b.source).toBe(LIST_KEY)
  })

  it('outside the window (one series draft a day) nothing changes: the series post is the carousel', () => {
    for (const date of ['2026-12-21', '2026-12-29', '2027-02-08']) {
      const drafts = igDay(date, { y2027: 0, list: 0, other: 10 })
      const series = drafts.filter((d) => d.series)
      expect(series).toHaveLength(1)
      const t = selectVisualTargets(drafts, { carousels: 1, reels: 1 })
      expect(t.carouselIds).toEqual([series[0].id])
      expect(t.reelIds).toHaveLength(1)
    }
  })
})

describe('degraded window Monday — no y2027 draft (failed or rejected)', () => {
  it('the list becomes the first Threads post and its self-link goes to /fortune (wk_all)', async () => {
    const date = '2027-01-18'
    h.byDate[date] = threadsDay(date).map((d) =>
      d.id === 'y27' ? { ...d, status: 'rejected' as const } : d
    )
    const first = await pickNextPlatformDraft(
      date,
      ['en'],
      'threads',
      new Date(`${date}T12:05:00Z`)
    )
    expect(first?.id).toBe('wk-all')
    const target = selfLinkTarget(first!)
    expect(target.path).toBe('/fortune')
    expect(target.campaign).toBe('wk_all')
  })
})

/* ===================== 4. 은퇴한 캘린더 각도 ===================== */

describe('retired calendar angles are never chosen', () => {
  it('rotation over the window never picks k1/k4; each active angle returns after 9-10 days', () => {
    const seen = new Map<number, string>()
    for (const date of windowDates()) {
      const name = subjectFor('calendar', date).nameEn
      expect(name).not.toMatch(/a day to sign\?|spend or save today\?/)
      const id = topicIdOf({ category: 'calendar', cardName: name })!
      const k = Number(id.slice(1))
      expect(CALENDAR_ANGLES[k].retired).toBeUndefined()
      const prev = seen.get(k)
      if (prev) {
        const gap = (Date.parse(date) - Date.parse(prev)) / 86_400_000
        expect(gap).toBeGreaterThanOrEqual(9)
      }
      seen.set(k, date)
    }
    expect([...seen.keys()].sort((a, b) => a - b)).toEqual([...ACTIVE_CALENDAR_ANGLES])
  })

  it('a plan stored before the change (k1/k4 inside) never brings them back', () => {
    const stored = { calendarAngles: [1, 4], formats: { tarot: 'list3' }, effectiveFrom: FIRST }
    const plan = sanitizeTopicPlan(stored)!
    expect(plan.calendarAngles).toEqual([])
    for (const date of windowDates()) {
      expect(subjectFor('calendar', date, plan).nameEn).toBe(subjectFor('calendar', date).nameEn)
    }
  })

  it('angle ids stay where they were (stored indices and past rows keep their meaning)', () => {
    expect(CALENDAR_ANGLES.map((a) => a.en)).toEqual([
      'a day for big decisions?',
      'a day to sign?',
      'time for the honest talk?',
      'a day to rest?',
      'spend or save today?',
      'start something new?',
      'a day to mend things?',
      'make the bold career move?',
      'push or pace yourself?',
      'clear the backlog?',
      'book the meeting or the date?',
      'plan the week ahead?',
    ])
    expect(ACTIVE_CALENDAR_ANGLES).toEqual([0, 2, 3, 5, 6, 7, 8, 9, 10, 11])
    expect(
      topicIdOf({ category: 'calendar', cardName: 'Fire-Snake day: spend or save today?' })
    ).toBe('k4')
    expect(topicIdOf({ category: 'calendar', cardName: 'Wood-Ox day: a day to sign?' })).toBe('k1')
    const [y, m, d] = '2027-01-20'.split('-').map(Number)
    const { jdn } = computeDayPillarIndices(y, m, d)
    expect(
      subjectFor('calendar', '2027-01-20').nameEn.endsWith(
        `: ${CALENDAR_ANGLES[activeCalendarAngleIndex(jdn)].en}`
      )
    ).toBe(true)
  })
})
