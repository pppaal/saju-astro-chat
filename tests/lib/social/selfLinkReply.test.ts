/**
 * selfLinkReply — 그날 첫 Threads 글에 우리 계정이 다는 무료 페이지 링크 답글(하루 1번).
 * 인메모리 Redis(진짜 pause.ts) + fetch mock. 네트워크·Claude 없음.
 *
 * 핀: 카테고리 → 실제 무료 경로 + UTM · 결정론 문구 · 공개 문구 규칙(링크는 이 하나만) ·
 * 대상 = 그날 가장 먼저 나간 Threads 글(우리 글) · 하루 1번·글당 1번 · 일시정지·kill switch ·
 * Redis 불가 = 게시 안 함 · 실패 시 그날 재시도 없음 · 기록(비교용) · 링크 단 날 vs 안 단 날 비교.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { FakeRedis } from './agent/fakeRedis'
import type { SocialPostDraft, SocialVariant } from '@/lib/social/types'

const h = vi.hoisted(() => ({ ref: null as null | { up: boolean } }))
vi.mock('@/lib/cache/redis-cache', async () => {
  const m = await import('./agent/fakeRedis')
  const f = m.newFakeRedis()
  h.ref = f
  return m.createFakeRedisModule(f)
})
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
const goal = vi.hoisted(() => ({ value: 'goal_own' as string, asked: 0, mayAct: true }))
vi.mock('@/lib/sales/store', () => ({
  aiMayAct: vi.fn(async () => goal.mayAct),
  postGoal: vi.fn(async () => {
    goal.asked++
    return goal.value
  }),
}))
vi.mock('@/lib/social/threadsToken', () => ({ getThreadsAccessToken: vi.fn(async () => 'TT') }))

import {
  SELF_LINK_COMPARE_DAYS,
  SELF_LINK_PATHS,
  buildSelfLinkView,
  SELF_LINK_TEMPLATES,
  compareSelfLinkDays,
  pickFirstThreadsPost,
  readSelfLinkRecords,
  runSelfLinkReply,
  selfLinkDayKey,
  selfLinkPostKey,
  selfLinkRecordKey,
  selfLinkTarget,
  SERIES_SELF_LINK_TEMPLATES,
  selfLinkReplyEnabled,
  selfLinkSummaryLines,
  selfLinkText,
  selfLinkTextProblems,
  selfLinkUrl,
  TOON_GOAL_TEMPLATES,
  type SelfLinkRecord,
} from '@/lib/social/selfLinkReply'
import { PRODUCT_REPLIES } from '@/lib/social/product/words'
import { pauseKey } from '@/lib/social/pause'
import { ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import { getThreadsAccessToken } from '@/lib/social/threadsToken'
import { SOCIAL_CATEGORIES, type SocialCategory } from '@/lib/social/types'

const R = () => h.ref as unknown as FakeRedis
const DATE = '2026-12-09'
const NOW = new Date('2026-12-09T13:10:00Z') // 첫 글 13:05 직후
const originalEnv = process.env
const fetchMock = vi.fn()
const ORIGINAL_FETCH = global.fetch

function variant(platform: 'threads' | 'instagram', over: Partial<SocialVariant> = {}) {
  return { platform, caption: 'cap', hashtags: [], ...over } as SocialVariant
}
function draft(id: string, category: SocialCategory, variants: SocialVariant[]): SocialPostDraft {
  return {
    id,
    date: DATE,
    locale: 'en',
    category,
    cardName: id,
    cardImage: '/x.png',
    isReversed: false,
    hook: 'h',
    variants,
    status: 'published',
    createdAt: '',
    updatedAt: '',
  }
}

const DRAFTS = [
  draft('d2', 'saju', [
    variant('threads', { externalId: 'T_LATER', publishedAt: '2026-12-09T15:05:00Z' }),
  ]),
  draft('d1', 'tarot', [
    variant('threads', { externalId: 'T_FIRST', publishedAt: '2026-12-09T13:05:00Z' }),
    variant('instagram', { externalId: 'I1', publishedAt: '2026-12-09T12:05:00Z' }),
  ]),
  draft('d3', 'zodiac', [variant('threads')]), // 미발행
]

function ok(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}
function forms() {
  return fetchMock.mock.calls.map((c) => ({
    url: String(c[0]),
    form: Object.fromEntries(new URLSearchParams(String((c[1] as RequestInit).body))),
  }))
}
const run = (over: { now?: Date; drafts?: SocialPostDraft[] } = {}) =>
  runSelfLinkReply({
    date: DATE,
    now: over.now ?? NOW,
    getDrafts: async () => over.drafts ?? DRAFTS,
  })

beforeEach(() => {
  const f = R()
  f.up = true
  f.failWrites.clear()
  f.store.clear()
  f.ttls.clear()
  f.log.length = 0
  process.env = { ...originalEnv, THREADS_USER_ID: 'tu1' }
  delete process.env.SOCIAL_SELF_LINK_REPLY
  delete process.env.NEXT_PUBLIC_BASE_URL
  goal.value = 'goal_own'
  goal.asked = 0
  goal.mayAct = true
  fetchMock.mockReset()
  let seq = 0
  fetchMock.mockImplementation(async (url: string) =>
    String(url).endsWith('/threads_publish') ? ok({ id: 'REPLY1' }) : ok({ id: `C${++seq}` })
  )
  global.fetch = fetchMock as unknown as typeof fetch
  vi.mocked(getThreadsAccessToken).mockResolvedValue('TT')
})
afterEach(() => {
  process.env = originalEnv
  global.fetch = ORIGINAL_FETCH
})

describe('links and text', () => {
  it('every category points at a real public free page, with UTM', () => {
    for (const c of SOCIAL_CATEGORIES) {
      const p = SELF_LINK_PATHS[c]
      const file = path.join(
        process.cwd(),
        'src',
        'app',
        ...p.split('/').filter(Boolean),
        'page.tsx'
      )
      expect(existsSync(file), `${c} → ${file}`).toBe(true)
    }
    // 성장 계획 #2 — 달력 글은 무료 달력(/calendar, 생년월일만 · 로그인 없음)으로 바로 보낸다.
    expect(SELF_LINK_PATHS.calendar).toBe('/calendar')
    expect(selfLinkUrl('calendar')).toBe(
      'https://destinypal.com/calendar?utm_source=threads&utm_medium=self_reply&utm_campaign=calendar'
    )
    expect(selfLinkUrl('compatibility')).toBe(
      'https://destinypal.com/compatibility/free?utm_source=threads&utm_medium=self_reply&utm_campaign=compatibility'
    )
    expect(selfLinkUrl('tarot')).toContain('/tarot/daily?')
    process.env.NEXT_PUBLIC_BASE_URL = 'https://staging.example.com/'
    expect(selfLinkUrl('saju')).toBe(
      'https://staging.example.com/free?utm_source=threads&utm_medium=self_reply&utm_campaign=saju'
    )
  })

  it('every template passes the public text rules (no bait, no question, one URL)', () => {
    for (const c of SOCIAL_CATEGORIES) {
      for (const day of ['2026-12-09', '2026-12-10', '2026-12-11']) {
        const text = selfLinkText(c, day)
        expect(selfLinkTextProblems(text, selfLinkUrl(c)), text).toEqual([])
        expect(text.split('http').length).toBe(2)
      }
      expect(SELF_LINK_TEMPLATES[c]).toHaveLength(2)
    }
  })

  it('is deterministic per day and category', () => {
    expect(selfLinkText('tarot', DATE)).toBe(selfLinkText('tarot', DATE))
    const seen = new Set(
      Array.from({ length: 20 }, (_, i) => selfLinkText('tarot', `2026-12-${10 + i}`))
    )
    expect(seen.size).toBe(2) // 두 문장을 날짜로 번갈아
  })

  it('the validator rejects bait, extra links, mentions, questions and foreign URLs', () => {
    const url = selfLinkUrl('tarot')
    expect(selfLinkTextProblems(`Tag a friend who needs this: ${url}`, url)).toContain(
      'banned:tag_ask'
    )
    expect(selfLinkTextProblems(`See also other.com: ${url}`, url)).toContain('extra_url')
    expect(selfLinkTextProblems(`DM me or @someone: ${url}`, url)).toContain('off_platform_contact')
    expect(selfLinkTextProblems(`Want a reading? ${url}`, url)).toContain('question')
    expect(selfLinkTextProblems(`You'll love this: ${url}`, url)).toContain('personal_prediction')
    expect(selfLinkTextProblems(`Comment below for more ${url}`, url)).toContain(
      'banned:comment_ask'
    )
    expect(selfLinkTextProblems(`Free: ${url} ${url}`, url)).toContain('url_count')
    const foreign = 'https://evil.example/free'
    expect(selfLinkTextProblems(`Free: ${foreign}`, foreign)).toContain('foreign_url')
  })

  it('kill switch: on by default, off for off|false|0', () => {
    expect(selfLinkReplyEnabled()).toBe(true)
    for (const v of ['off', 'FALSE', '0']) {
      process.env.SOCIAL_SELF_LINK_REPLY = v
      expect(selfLinkReplyEnabled()).toBe(false)
    }
  })
})

const selectLinkTargetFor = (series: 'y2027' | 'week12', slug: string) =>
  selfLinkTarget({ category: 'zodiac', series, seriesSlug: slug })

describe('series first post (series.ts) — y2027 ⇒ /2027, week12 ⇒ /fortune/<animal>, still once a day', () => {
  it('y2027 drafts link to the free 2027 preview; week12 to the animal page; slug all ⇒ /fortune', () => {
    const y = selfLinkTarget({ category: 'zodiac', series: 'y2027', seriesSlug: 'sheep' })
    expect(y).toEqual({ path: '/2027', campaign: 'y27_sheep', series: 'y2027' })
    expect(selfLinkUrl('zodiac', y)).toBe(
      'https://destinypal.com/2027?utm_source=threads&utm_medium=self_reply&utm_campaign=y27_sheep'
    )
    // 입춘 · 설(slug all) 도 /2027, 이상한 slug 는 캠페인에 쓰지 않는다.
    expect(selectLinkTargetFor('y2027', 'all')).toEqual({
      path: '/2027',
      campaign: 'y27_all',
      series: 'y2027',
    })
    expect(selectLinkTargetFor('y2027', '../admin').campaign).toBe('y27_all')
    const w = selfLinkTarget({ category: 'zodiac', series: 'week12', seriesSlug: 'all' })
    expect(w).toEqual({ path: '/fortune', campaign: 'wk_all', series: 'week12' })
    // 이상한 slug 는 경로로 쓰지 않는다.
    const odd = selfLinkTarget({ category: 'zodiac', series: 'week12', seriesSlug: '../admin' })
    expect(odd.path).toBe('/fortune')
    // 시리즈가 아니면 기존 카테고리 경로.
    expect(selfLinkTarget({ category: 'tarot' })).toEqual({
      path: SELF_LINK_PATHS.tarot,
      campaign: 'tarot',
    })
  })

  it('year report flag off (/2027 is a 404): y2027 falls back to /fortune/<animal> and the old daily wording', () => {
    process.env.YEAR_REPORT_2027 = 'off'
    try {
      const y = selectLinkTargetFor('y2027', 'rat')
      expect(y).toEqual({ path: '/fortune/rat', campaign: 'y27_rat', series: 'y2027' })
      expect(selectLinkTargetFor('y2027', 'all').path).toBe('/fortune')
      for (const slug of ['all', ...ZODIAC_ANIMALS.map((a) => a.slug)]) {
        const target = selectLinkTargetFor('y2027', slug)
        for (const day of ['2026-12-26', '2026-12-27']) {
          const text = selfLinkText('zodiac', day, target)
          expect(text, text).not.toMatch(/2027|birth date/i)
          expect(text, text).toMatch(/https:\/\/destinypal\.com\/fortune/)
          expect(selfLinkTextProblems(text, selfLinkUrl('zodiac', target)), text).toEqual([])
        }
      }
    } finally {
      delete process.env.YEAR_REPORT_2027
    }
    expect(selectLinkTargetFor('y2027', 'rat').path).toBe('/2027')
  })

  it('every series target page exists in the app and every series text passes the rules', () => {
    expect(existsSync(path.join(process.cwd(), 'src/app/2027/page.tsx'))).toBe(true)
    expect(existsSync(path.join(process.cwd(), 'src/app/fortune/page.tsx'))).toBe(true)
    expect(existsSync(path.join(process.cwd(), 'src/app/fortune/[animal]/page.tsx'))).toBe(true)
    for (const series of ['y2027', 'week12'] as const) {
      expect(SERIES_SELF_LINK_TEMPLATES[series]).toHaveLength(2)
      for (const slug of ['all', ...ZODIAC_ANIMALS.map((a) => a.slug)]) {
        const target = selfLinkTarget({ category: 'zodiac', series, seriesSlug: slug })
        for (const day of ['2026-12-26', '2026-12-27', '2027-02-09']) {
          const text = selfLinkText('zodiac', day, target)
          expect(selfLinkTextProblems(text, selfLinkUrl('zodiac', target)), text).toEqual([])
        }
      }
    }
  })

  it('no sentence before /2027 promises more than the free look there shows', () => {
    const all = [
      ...SERIES_SELF_LINK_TEMPLATES.y2027,
      ...TOON_GOAL_TEMPLATES.tarot.year,
      ...TOON_GOAL_TEMPLATES.sky.year,
      ...PRODUCT_REPLIES.year,
    ]
    for (const text of all) {
      // most key weeks are locked, and the Korean new year is the same moment for everybody
      expect(text).not.toMatch(/\b(whole|all|every|full|entire|starts?)\b/i)
      expect(text).toMatch(/free/i)
    }
  })

  it('y2027 text promises only the free 2027 preview (birth date) — no daily reading, price or "today"', () => {
    for (const slug of ['all', ...ZODIAC_ANIMALS.map((a) => a.slug)]) {
      const target = selectLinkTargetFor('y2027', slug)
      for (const day of ['2026-12-26', '2026-12-27', '2027-02-03']) {
        const text = selfLinkText('zodiac', day, target)
        expect(text, text).toMatch(/2027/)
        expect(text, text).toMatch(/free/i)
        expect(text, text).toMatch(/birth date/i)
        expect(text, text).not.toMatch(/daily|\btoday|\$|credit|money|health|you will|you'll/i)
        expect(text, text).toMatch(
          /: https:\/\/destinypal\.com\/2027\?utm_source=threads&utm_medium=self_reply&utm_campaign=y27_/
        )
      }
    }
  })

  it('week12 text promises only what /fortune/<animal> gives (a free daily reading) — no 2027 or week-ahead page', () => {
    for (const series of ['week12'] as const) {
      for (const slug of ['all', ...ZODIAC_ANIMALS.map((a) => a.slug)]) {
        const target = selectLinkTargetFor(series, slug)
        for (const day of ['2026-12-26', '2026-12-27', '2027-02-09']) {
          const text = selfLinkText('zodiac', day, target)
          expect(text, text).not.toMatch(/2027|goat year|week[- ]ahead|week ahead/i)
          expect(text, text).toMatch(/daily/i)
          // /fortune 은 KST 날짜 — 미 동부 오전 10시부터 다음 날을 보여 주므로 "today" 약속 없음.
          expect(text, text).not.toMatch(/\btoday/i)
        }
      }
    }
    // /fortune/sheep 페이지는 Sheep 으로 쓴다 — 글의 Goat 와 이어 준다.
    expect(selfLinkText('zodiac', '2026-12-26', selectLinkTargetFor('week12', 'sheep'))).toMatch(
      /^A free daily reading for Goat-year people \(also called Sheep\): https:\/\/destinypal\.com\/fortune\/sheep\?/
    )
    // 'all' ⇒ 열두 띠 목록 페이지.
    expect(selfLinkText('zodiac', '2026-12-26', selectLinkTargetFor('week12', 'all'))).toMatch(
      /^Free daily readings for all 12 animals: https:\/\/destinypal\.com\/fortune\?/
    )
  })

  it('the regular zodiac self-link (/fortune, KST date) never promises "today" either', () => {
    // 2026-12 검증 리뷰: SOCIAL_SERIES=off 이거나 시리즈 초안이 반복 방지로 빠진 날 나가는 문장.
    for (const t of SELF_LINK_TEMPLATES.zodiac) {
      expect(t, t).not.toMatch(/\btoday/i)
      expect(t, t).toMatch(/daily/i)
    }
    for (const day of ['2026-12-26', '2026-12-27']) {
      const text = selfLinkText('zodiac', day)
      expect(text, text).not.toMatch(/\btoday/i)
    }
  })

  it('posts the series link when the first Threads post of the day is the series draft', async () => {
    const series: SocialPostDraft = {
      ...draft('s1', 'zodiac', [
        variant('threads', { externalId: 'T_SERIES', publishedAt: '2026-12-09T12:05:00Z' }),
      ]),
      series: 'y2027',
      seriesSlug: 'rabbit',
    }
    const r = await run({ drafts: [...DRAFTS, series] })
    expect(r).toMatchObject({ status: 'posted', postId: 'T_SERIES', category: 'zodiac' })
    const calls = forms()
    expect(calls[0].form.text).toContain(
      'https://destinypal.com/2027?utm_source=threads&utm_medium=self_reply&utm_campaign=y27_rabbit'
    )
    expect(calls.filter((c) => c.url.endsWith('/threads_publish'))).toHaveLength(1)
    // 같은 날 두 번째 실행은 아무것도 달지 않는다.
    fetchMock.mockClear()
    const again = await run({ drafts: [...DRAFTS, series] })
    expect(again.status).not.toBe('posted')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('pickFirstThreadsPost', () => {
  it('earliest published Threads variant of the day (Instagram and unpublished ignored)', () => {
    const first = pickFirstThreadsPost(DRAFTS)
    expect(first?.postId).toBe('T_FIRST')
    expect(first?.draft.id).toBe('d1')
    expect(pickFirstThreadsPost([DRAFTS[2]])).toBeNull()
  })
})

describe('runSelfLinkReply', () => {
  it('posts one reply on our first Threads post with the category link, records it', async () => {
    const r = await run()
    expect(r).toEqual({ status: 'posted', postId: 'T_FIRST', replyId: 'REPLY1', category: 'tarot' })
    const calls = forms()
    expect(calls).toHaveLength(2)
    expect(calls[0].url).toBe('https://graph.threads.net/v1.0/tu1/threads')
    expect(calls[0].form).toMatchObject({
      media_type: 'TEXT',
      reply_to_id: 'T_FIRST',
      text: selfLinkText('tarot', DATE),
    })
    expect(calls[0].form.text).toContain(
      'https://destinypal.com/tarot/daily?utm_source=threads&utm_medium=self_reply&utm_campaign=tarot'
    )
    expect(calls[1].url).toBe('https://graph.threads.net/v1.0/tu1/threads_publish')
    expect(R().store.get(selfLinkDayKey(DATE))).toBe('done:REPLY1')
    expect(R().store.get(selfLinkPostKey('T_FIRST'))).toBe('done:REPLY1')
    expect(R().store.get(selfLinkRecordKey(DATE))).toEqual({
      date: DATE,
      postId: 'T_FIRST',
      replyId: 'REPLY1',
      draftId: 'd1',
      category: 'tarot',
      url: selfLinkUrl('tarot'),
      at: NOW.toISOString(),
    })
    const recs = await readSelfLinkRecords([DATE, '2026-12-08'])
    expect([...recs.keys()]).toEqual([DATE])
  })

  it('at most once per day — later runs (and later posts) get nothing', async () => {
    await run()
    fetchMock.mockClear()
    const later = new Date('2026-12-09T15:10:00Z')
    expect((await run({ now: later })).status).toBe('already_done')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('at most once per post (post lock held from an earlier day key) ⇒ no reply', async () => {
    R().store.set(selfLinkPostKey('T_FIRST'), 'done:OLD')
    expect((await run()).status).toBe('already_done')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('kill switch off ⇒ nothing read or posted', async () => {
    process.env.SOCIAL_SELF_LINK_REPLY = 'off'
    expect((await run()).status).toBe('disabled')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(R().store.size).toBe(0)
  })

  it('Threads not configured ⇒ not_configured', async () => {
    delete process.env.THREADS_USER_ID
    expect((await run()).status).toBe('not_configured')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('respects the pause switch (threads, replies, all) and fails closed when unreadable', async () => {
    const flag = (scope: string) => ({
      scope,
      until: null,
      reason: 't',
      setBy: 'admin@example.com',
      via: 'button',
      setAt: '2026-12-09T12:00:00Z',
    })
    for (const scope of ['threads', 'replies', 'all'] as const) {
      R().store.clear()
      R().store.set(pauseKey(scope), flag(scope))
      expect((await run()).status, scope).toBe('paused')
    }
    R().store.clear()
    R().up = false
    expect((await run()).status).toBe('paused')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('no published Threads post yet ⇒ no_post', async () => {
    expect((await run({ drafts: [DRAFTS[2]] })).status).toBe('no_post')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('first post older than 6 hours ⇒ too_old (no reply on stale posts)', async () => {
    const r = await run({ now: new Date('2026-12-09T19:06:00Z') })
    expect(r.status).toBe('too_old')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(R().store.has(selfLinkDayKey(DATE))).toBe(false)
  })

  it('a day lock that cannot be confirmed ⇒ no reply', async () => {
    R().failWrites.add(selfLinkDayKey(DATE))
    expect((await run()).status).toBe('lock_unavailable')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a failed reply is not retried that day (no double comment)', async () => {
    fetchMock.mockResolvedValue(ok({ error: { code: 10, type: 'OAuthException' } }, 400))
    const r = await run()
    expect(r).toMatchObject({ status: 'failed', postId: 'T_FIRST' })
    expect(R().store.get(selfLinkDayKey(DATE))).toBe('failed:permission')
    expect(R().store.has(selfLinkRecordKey(DATE))).toBe(false)
    fetchMock.mockClear()
    expect((await run()).status).toBe('already_done')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a publish-step 5xx is not retried (result unknown ⇒ avoid a second comment)', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      String(url).endsWith('/threads_publish') ? ok({}, 503) : ok({ id: 'C1' })
    )
    expect((await run()).status).toBe('failed')
    expect(
      fetchMock.mock.calls.filter((c) => String(c[0]).endsWith('/threads_publish'))
    ).toHaveLength(1)
  })

  it('no token ⇒ no reply, no retry today', async () => {
    vi.mocked(getThreadsAccessToken).mockResolvedValueOnce(null as never)
    expect((await run()).status).toBe('no_token')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(R().store.get(selfLinkDayKey(DATE))).toBe('failed:no_token')
  })

  it('never throws', async () => {
    const r = await runSelfLinkReply({
      date: DATE,
      now: NOW,
      getDrafts: async () => {
        throw new Error('boom')
      },
    })
    expect(r.status).toBe('failed')
  })
})

describe('a day with comics: up to three replies, each with its own label and sentence', () => {
  const DAY = '2027-01-12'
  const at = (hhmm: string, plus = 0) => `2027-01-${12 + plus}T${hhmm}:00Z`
  const out = (id: string, hhmm: string, over: Partial<SocialPostDraft>, plus = 0) => ({
    ...draft(id, 'tarot', [
      variant('threads', { externalId: `T_${id}`, publishedAt: at(hhmm, plus) }),
    ]),
    date: DAY,
    ...over,
  })
  const toon = (series: string) => ({ toon: { series, on: 'threads' } }) as Partial<SocialPostDraft>
  const card = (product = 'year') =>
    ({
      extra: {
        kind: 'product',
        on: 'threads',
        label: `product_${product}`,
        card: { product, who: 'x', title: 'x', lines: ['x'], alt: 'x' },
      },
    }) as Partial<SocialPostDraft>
  const text = {
    extra: { kind: 'text', on: 'threads', label: 'text_year' },
  } as Partial<SocialPostDraft>
  const ALL = [
    out('tarot', '15:05', toon('tarot')),
    out('animals', '17:05', toon('animals')),
    out('text', '21:05', text),
    out('sky', '01:05', toon('sky'), 1),
    out('card', '13:05', card()),
  ]
  const upTo = (iso: string) =>
    ALL.filter((d) => Date.parse(d.variants[0].publishedAt!) <= Date.parse(iso))
  const go = (iso: string, drafts = upTo(iso)) =>
    runSelfLinkReply({ date: DAY, now: new Date(iso), getDrafts: async () => drafts })
  const said = () => forms().filter((c) => c.form.text)

  it('the card first, then the first two comics, never the written post, never a fourth', async () => {
    goal.value = 'goal_year'
    const got: string[] = []
    for (const t of [at('13:10'), at('15:10'), at('17:10'), at('19:10'), at('21:10')]) {
      const r = await go(t)
      got.push(r.status === 'posted' ? r.postId! : r.status)
    }
    got.push((await go(at('01:10', 1))).status)
    expect(got).toEqual([
      'T_card',
      'T_tarot',
      'T_animals',
      'already_done',
      'already_done',
      'already_done',
    ])
    const texts = said().map((c) => c.form.text)
    expect(new Set(texts.map((t) => t.split(' http')[0])).size).toBe(3)
    expect(texts.map((t) => /utm_campaign=(\w+)/.exec(t)![1])).toEqual([
      'product_year',
      'toon_tarot',
      'toon_animals',
    ])
    for (const t of texts) expect(t).toContain('https://destinypal.com/2027?')
    // the record of the day is the first reply
    expect((R().store.get(selfLinkRecordKey(DAY)) as SelfLinkRecord).postId).toBe('T_card')
  })

  it('the sales AI is off or stopped: one a day, as before; stopped in the middle of the day: no further one', async () => {
    goal.mayAct = false
    expect((await go(at('13:10'))).postId).toBe('T_card')
    for (const t of [at('15:10'), at('17:10'), at('19:10')]) {
      expect((await go(t)).status).toBe('already_done')
    }
    expect(said()).toHaveLength(1)
    goal.mayAct = true
    expect((await go(at('19:10'))).status).toBe('posted')
    goal.mayAct = false
    expect((await go(at('19:20'))).status).toBe('already_done')
  })

  it('one reply a run, also when three posts wait', async () => {
    const late = upTo(at('17:10'))
    expect((await go(at('17:10'), late)).postId).toBe('T_card')
    expect(said()).toHaveLength(1)
  })

  it('without a card all three comics get one', async () => {
    const comics = ALL.filter((d) => d.toon)
    for (const [t, id] of [
      [at('15:10'), 'T_tarot'],
      [at('17:10'), 'T_animals'],
      [at('01:10', 1), 'T_sky'],
    ]) {
      const ready = comics.filter((d) => Date.parse(d.variants[0].publishedAt!) <= Date.parse(t))
      expect(await go(t, ready)).toMatchObject({ status: 'posted', postId: id })
    }
  })

  it('a day with only a written post gets nothing', async () => {
    expect((await go(at('21:10'), [ALL[2]])).status).toBe('no_post')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a refused reply uses up its place and its post', async () => {
    fetchMock.mockResolvedValueOnce(ok({ error: { code: 10, type: 'OAuthException' } }, 400))
    expect((await go(at('13:10'))).status).toBe('failed')
    expect((await go(at('13:20'))).status).toBe('already_done')
    expect((await go(at('15:10'))).postId).toBe('T_tarot')
    expect((await go(at('17:10'))).postId).toBe('T_animals')
    expect((await go(at('01:10', 1))).status).toBe('already_done')
  })

  it('never the same sentence twice on one day', async () => {
    const two = [out('a', '13:05', toon('tarot')), out('b', '15:05', toon('tarot'))]
    expect((await go(at('13:10'), [two[0]])).status).toBe('posted')
    expect((await go(at('15:10'), two)).status).toBe('already_done')
    expect(said()).toHaveLength(1)
  })

  it('no reply while the locks cannot be read or kept', async () => {
    R().failWrites.add(`${selfLinkDayKey(DAY)}:2`)
    expect((await go(at('13:10'))).status).toBe('posted')
    expect((await go(at('15:10'))).status).toBe('lock_unavailable')
    expect(said()).toHaveLength(1)
  })

  it('follows the page of the month, and never 2027 after February 6', () => {
    for (const series of ['tarot', 'animals', 'sky'] as const) {
      const d = (date: string) => ({ ...out('x', '15:05', toon(series)), date })
      for (const [date, g, path] of [
        [DAY, 'goal_year', '/2027'],
        ['2027-02-06', 'goal_year', '/2027'],
        ['2027-02-07', 'goal_year', '/calendar'],
        [DAY, 'goal_calendar', '/calendar'],
      ] as const) {
        const target = selfLinkTarget(d(date), g)
        expect(target, `${series} ${date} ${g}`).toMatchObject({ path, campaign: `toon_${series}` })
        for (const day of ['2027-01-12', '2027-01-13', '2027-01-14']) {
          const t = selfLinkText('tarot', day, target)
          expect(selfLinkTextProblems(t, selfLinkUrl('tarot', target)), t).toEqual([])
          if (path === '/calendar') expect(t).not.toContain('2027')
        }
      }
    }
    for (const product of ['year', 'calendar', 'couple', 'card'] as const) {
      for (const date of [DAY, '2027-02-07']) {
        const target = selfLinkTarget({ ...out('x', '13:05', card(product)), date })
        expect(target.campaign).toBe(`product_${product}`)
        if (date > '2027-02-06') expect(target.path).not.toBe('/2027')
        for (const day of ['2027-01-12', '2027-01-13', '2027-01-14']) {
          const t = selfLinkText('calendar', day, target)
          expect(selfLinkTextProblems(t, selfLinkUrl('calendar', target)), t).toEqual([])
        }
      }
    }
  })

  it('asks for the page once, and not at all without a comic', async () => {
    await go(at('15:10'))
    expect(goal.asked).toBe(1)
    await go(at('13:10'), [out('only', '13:05', card())])
    expect(goal.asked).toBe(1)
  })
})

describe('compareSelfLinkDays', () => {
  const day = (date: string, postId: string, views: number) =>
    ({
      date,
      drafts: [
        draft(`d-${date}`, 'saju', [
          variant('threads', {
            externalId: postId,
            publishedAt: `${date}T13:05:00Z`,
            metrics: { views, likes: 2, replies: 1, fetchedAt: `${date}T22:30:00Z` } as never,
          }),
        ]),
        draft(`d2-${date}`, 'tarot', [
          variant('threads', {
            externalId: `${postId}-later`,
            publishedAt: `${date}T19:05:00Z`,
            metrics: { views: 9999, likes: 0, replies: 0 } as never,
          }),
        ]),
      ],
    }) as { date: string; drafts: SocialPostDraft[] }

  const rec = (date: string, postId: string): SelfLinkRecord => ({
    date,
    postId,
    replyId: 'r',
    draftId: 'd',
    category: 'saju',
    url: 'u',
    at: `${date}T13:10:00Z`,
  })

  it('compares the first post of link days with the first post of no-link days', () => {
    const all = [
      day('2026-12-01', 'A', 100),
      day('2026-12-02', 'B', 300),
      day('2026-12-03', 'C', 200),
      day('2026-12-04', 'D', 50),
      day('2026-12-05', 'E', 70),
    ]
    const records = new Map([
      ['2026-12-02', rec('2026-12-02', 'B')],
      ['2026-12-03', rec('2026-12-03', 'C')],
      ['2026-12-05', rec('2026-12-05', 'OTHER')], // 다른 글에 달린 기록은 링크 없음으로
    ])
    const c = compareSelfLinkDays(all, records)
    expect(c.withLink).toEqual({ days: 2, medianViews: 250, medianLikes: 2, medianReplies: 1 })
    expect(c.withoutLink.days).toBe(3)
    expect(c.withoutLink.medianViews).toBe(70)
    expect(c.rows.map((r) => r.date)).toEqual([
      '2026-12-05',
      '2026-12-04',
      '2026-12-03',
      '2026-12-02',
      '2026-12-01',
    ])
    // 나중 글(9999 views)은 비교에 들어가지 않는다.
    expect(c.rows.every((r) => r.views < 9999)).toBe(true)
    expect(selfLinkSummaryLines(c)).toEqual([
      'threads first post of the day, self_link_reply=yes: n=2, median views 250, likes 2, replies 1',
      'threads first post of the day, self_link_reply=no: n=3, median views 70, likes 2, replies 1',
    ])
  })

  it('no summary lines until both groups have at least 2 days', () => {
    const c = compareSelfLinkDays([day('2026-12-01', 'A', 100)], new Map())
    expect(c.withLink.days).toBe(0)
    expect(selfLinkSummaryLines(c)).toEqual([])
  })
})

describe('buildSelfLinkView (admin insights)', () => {
  const withMetrics = (date: string, postId: string, views: number) => ({
    date,
    drafts: [
      draft(`d-${date}`, 'tarot', [
        variant('threads', {
          externalId: postId,
          publishedAt: `${date}T13:05:00Z`,
          metrics: { views, likes: 1, replies: 0 } as never,
        }),
      ]),
    ],
  })

  it("compares the last 28 days and returns today's record", async () => {
    const all = Array.from({ length: 35 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 10, 5 + i)).toISOString().slice(0, 10)
      return withMetrics(d, `P${i}`, 100 + i)
    })
    const today = all[all.length - 1].date
    R().store.set(selfLinkRecordKey(today), {
      date: today,
      postId: `P${all.length - 1}`,
      replyId: 'R',
      draftId: 'd',
      category: 'tarot',
      url: selfLinkUrl('tarot'),
      at: `${today}T13:10:00Z`,
    })
    const v = await buildSelfLinkView(all, today)
    expect(v.enabled).toBe(true)
    expect(v.today?.postId).toBe(`P${all.length - 1}`)
    expect(v.rows).toHaveLength(SELF_LINK_COMPARE_DAYS)
    expect(v.withLink.days).toBe(1)
    expect(v.withoutLink.days).toBe(SELF_LINK_COMPARE_DAYS - 1)
  })

  it('Redis down ⇒ no records, still a view', async () => {
    R().up = false
    const v = await buildSelfLinkView([withMetrics(DATE, 'A', 5)], DATE)
    expect(v.today).toBeNull()
    expect(v.withLink.days).toBe(0)
    expect(v.withoutLink.days).toBe(1)
  })
})
