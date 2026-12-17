import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { SocialCardTone, SocialPostDraft } from '@/lib/social/types'
import { SERIES_ALL_ANIMALS_CAROUSEL } from '@/lib/social/series'

const h = vi.hoisted(() => ({
  callJson: vi.fn(),
  getBudget: vi.fn(),
  getDrafts: vi.fn(),
  updateDraft: vi.fn(),
  renderKinetic: vi.fn(),
  renderCard: vi.fn(),
  videoConfigured: vi.fn(),
  readMarkers: vi.fn(),
  igConfigured: vi.fn(),
  dailyLimit: vi.fn(),
  repeatBlocked: vi.fn(),
}))

vi.mock('@/lib/social/llm', () => ({ callSocialClaudeJson: h.callJson }))
vi.mock('@/lib/social/spend', () => ({
  getSocialBudget: h.getBudget,
  kindAllowedInMode: (mode: string, kind: string) =>
    mode === 'full' ? true : mode === 'lean' ? kind === 'draft' || kind === 'reply' : false,
}))
vi.mock('@/lib/social/draftStore', () => ({
  getDrafts: h.getDrafts,
  updateDraft: h.updateDraft,
}))
vi.mock('@/lib/social/video', () => ({
  renderKineticReel: h.renderKinetic,
  renderCardReel: h.renderCard,
  isVideoConfigured: h.videoConfigured,
}))
vi.mock('@/lib/social/publish/marker', () => ({
  readPublishMarkers: h.readMarkers,
  markerMapKey: (id: string, p: string) => `${id}:${p}`,
}))
vi.mock('@/lib/social/publish/instagram', () => ({
  instagramAdapter: { isConfigured: h.igConfigured },
}))
vi.mock('@/lib/social/schedule', () => ({
  platformDailyLimit: h.dailyLimit,
  repeatBlockedIds: h.repeatBlocked,
  categoryOrderForDate: () => ['tarot', 'saju', 'astrology', 'compatibility', 'calendar', 'zodiac'],
}))

import {
  CAROUSEL_CTA_HEADING,
  VISUAL_SYSTEM_PROMPT,
  allCaps,
  buildCarouselPrompt,
  buildReelPrompt,
  DEFAULT_CAROUSELS_PER_DAY,
  carouselsPerDay,
  kineticReelsPerDay,
  planDayTones,
  renderDailyVisuals,
  selectVisualTargets,
  textProblem,
  validateBeats,
  validateSlides,
  visualDetailTokens,
} from '@/lib/social/visuals'
import { SAFETY_SYSTEM_PROMPT } from '@/lib/social/draftJudge'

/* ===================== fixtures ===================== */

const DATE = '2026-12-09'
const BG = 'https://abc.public.blob.vercel-storage.com/social/bg/2026-12-09-saju.png'

function draft(
  id: string,
  o: Partial<SocialPostDraft> & { ig?: number; igPublished?: boolean } = {}
): SocialPostDraft {
  const { ig, igPublished, ...rest } = o
  return {
    id,
    date: DATE,
    locale: 'en',
    category: 'tarot',
    cardName: 'The Tower (reversed)',
    cardImage: '/cards/major/16.png',
    isReversed: true,
    hook: 'The shake-up you can steer',
    variants: [
      {
        platform: 'instagram',
        caption: 'The Tower, reversed: upheaval you can see coming.',
        hashtags: ['#koreanastrology'],
        ...(igPublished ? { externalId: 'ig-1', publishedAt: '2026-12-09T15:05:00Z' } : {}),
      },
      { platform: 'threads', caption: 'the tower, reversed.', hashtags: [] },
    ],
    status: 'pending',
    createdAt: '2026-12-09T08:40:00Z',
    updatedAt: '2026-12-09T08:40:00Z',
    angle: 'A',
    format: 'classic',
    subjectDetails: ['upheaval', 'sudden change', 'revelation', 'awakening'],
    ...(ig !== undefined ? { judge: { instagram: ig, threads: 5, candidates: 3 } } : {}),
    ...rest,
  }
}

const TAROT_DETAILS = [
  'The Tower (reversed)',
  'upheaval',
  'sudden change',
  'revelation',
  'awakening',
]

const GOOD_SLIDES = {
  slides: [
    { kind: 'cover', heading: 'The Tower, reversed: the shake-up you can steer' },
    {
      kind: 'detail',
      heading: 'The tower cracks slowly',
      body: 'Reversed, it points to upheaval you can see coming.',
    },
    {
      kind: 'detail',
      heading: 'Revelation without the drama',
      body: 'Something you half-knew becomes clear today.',
    },
    {
      kind: 'detail',
      heading: 'Small repairs, big relief',
      body: 'Fix one crack today and the sudden change loses its bite.',
    },
  ],
}

const GOOD_BEATS = {
  beats: [
    { text: 'The Tower, reversed', seconds: 2.0 },
    { text: 'Upheaval you can see coming', seconds: 2.2 },
    { text: 'Small repairs beat a big collapse', seconds: 2.4 },
    { text: 'Let the revelation land', seconds: 1.8 },
    { text: 'free reading — link in bio', seconds: 1.6 },
  ],
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

let store: SocialPostDraft[] = []
// safety — 비주얼 묶음 안전 검사 응답 (kind safety). { fail } 이면 호출 실패.
let llmOutputs: { carousel: unknown; reel: unknown; safety: unknown }
const SAFE = { instagram: { ok: true, reason: '' }, threads: { ok: true, reason: '' } }
const UNSAFE = {
  instagram: { ok: false, reason: 'engagement bait' },
  threads: { ok: false, reason: 'engagement bait' },
}
type CallReq = { kind: string; systemPrompt: string; userPrompt: string; label?: string }
const callsOf = (kind: string): CallReq[] =>
  h.callJson.mock.calls.map((c) => c[0] as CallReq).filter((r) => r.kind === kind)

function useStore(drafts: SocialPostDraft[]) {
  store = clone(drafts)
}

const savedEnv = { ...process.env }

beforeEach(() => {
  vi.clearAllMocks()
  delete process.env.SOCIAL_IG_CAROUSELS
  delete process.env.SOCIAL_KINETIC_REELS
  process.env.BLOB_READ_WRITE_TOKEN = 'tok'
  store = []
  llmOutputs = { carousel: GOOD_SLIDES, reel: GOOD_BEATS, safety: SAFE }

  h.getDrafts.mockImplementation(async () => clone(store))
  h.updateDraft.mockImplementation(
    async (_date: string, id: string, patch: Partial<SocialPostDraft>) => {
      const i = store.findIndex((d) => d.id === id)
      if (i < 0) return null
      store[i] = { ...store[i], ...clone(patch) }
      return clone(store[i])
    }
  )
  h.getBudget.mockResolvedValue({ mode: 'full' })
  h.callJson.mockImplementation(
    async (req: { kind: string; userPrompt: string }, parse: (raw: unknown) => unknown) => {
      if (req.kind === 'safety') {
        const out = llmOutputs.safety as { fail?: string }
        if (out && typeof out.fail === 'string')
          return { ok: false, reason: out.fail, usd: 0, mode: 'full' }
        const verdict = parse(clone(llmOutputs.safety))
        if (verdict === null) return { ok: false, reason: 'invalid_json', usd: 0.01, mode: 'full' }
        return { ok: true, data: verdict, usd: 0.01, model: 'm', mode: 'full' }
      }
      const raw = req.userPrompt.startsWith('TASK: carousel')
        ? llmOutputs.carousel
        : llmOutputs.reel
      const data = parse(clone(raw))
      if (data === null) return { ok: false, reason: 'invalid_json', usd: 0.03, mode: 'full' }
      return { ok: true, data, usd: 0.04, model: 'claude-opus-5-5', mode: 'full' }
    }
  )
  h.renderKinetic.mockImplementation(
    async (p: { date: string; draftId: string }) =>
      `https://blob.test/social/reel/${p.date}-${p.draftId}-kinetic.mp4`
  )
  h.renderCard.mockImplementation(
    async (p: { date: string; draftId?: string }) =>
      `https://blob.test/social/reel/${p.date}-${p.draftId}-kenburns.mp4`
  )
  h.videoConfigured.mockReturnValue(false)
  h.readMarkers.mockResolvedValue(new Map())
  h.igConfigured.mockReturnValue(true)
  h.dailyLimit.mockReturnValue(3)
  h.repeatBlocked.mockResolvedValue(new Set())
})

afterEach(() => {
  process.env = { ...savedEnv }
})

/* ===================== env ===================== */

describe('carouselsPerDay / kineticReelsPerDay', () => {
  it('SOCIAL_IG_CAROUSELS: unset/on ⇒ 1 (IG 3/day = 캐러셀 1 + 릴스 1 + ink 단일 1), off/0 ⇒ 0, n ⇒ 0..3, 알 수 없는 값 ⇒ 기본 1', () => {
    expect(DEFAULT_CAROUSELS_PER_DAY).toBe(1)
    const cases: Array<[string | undefined, number]> = [
      [undefined, 1],
      ['', 1],
      ['on', 1],
      ['ON', 1],
      ['off', 0],
      ['0', 0],
      ['false', 0],
      ['1', 1],
      ['2', 2],
      ['3', 3],
      ['9', 3],
      ['-1', 0],
      ['banana', 1],
    ]
    for (const [v, want] of cases) {
      if (v === undefined) delete process.env.SOCIAL_IG_CAROUSELS
      else process.env.SOCIAL_IG_CAROUSELS = v
      expect(carouselsPerDay(), `SOCIAL_IG_CAROUSELS=${v}`).toBe(want)
    }
  })

  it('SOCIAL_KINETIC_REELS: unset/on ⇒ 1, off/0 ⇒ 0, n ⇒ 0..2; Blob 토큰 없으면 항상 0', () => {
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    const cases: Array<[string | undefined, number]> = [
      [undefined, 1],
      ['on', 1],
      ['off', 0],
      ['0', 0],
      ['1', 1],
      ['2', 2],
      ['5', 2],
    ]
    for (const [v, want] of cases) {
      if (v === undefined) delete process.env.SOCIAL_KINETIC_REELS
      else process.env.SOCIAL_KINETIC_REELS = v
      expect(kineticReelsPerDay(), `SOCIAL_KINETIC_REELS=${v}`).toBe(want)
    }
    delete process.env.BLOB_READ_WRITE_TOKEN
    process.env.SOCIAL_KINETIC_REELS = '2'
    expect(kineticReelsPerDay()).toBe(0)
  })
})

/* ===================== 대상 선정 ===================== */

describe('textProblem — safety rules on slide and beat text', () => {
  it('rejects fear, money/health/safety promises and the "who\'s yours?" tic; passes plain copy', () => {
    expect(textProblem('Brace yourself for 2027')).toBe('unsafe:fear')
    expect(textProblem('The raise you have been waiting for')).toBe('unsafe:money_promise')
    expect(textProblem('The depression card, explained')).toBe('unsafe:health_claim')
    expect(textProblem('Drive carefully on Sunday')).toBe('unsafe:safety_warning')
    expect(textProblem("Who's yours?")).toBe('unsafe:whos_yours')
    expect(textProblem('Wednesday is the easy day for Rabbit years')).toBeNull()
  })
})

describe('selectVisualTargets', () => {
  const one = { carousels: 1, reels: 1 }

  it('캐러셀은 각도 B 의 list3/myth_fact/save_for_later 우선, 릴스는 남은 것 중 judge.instagram 최고 — 겹치지 않음', () => {
    const drafts = [
      draft('a', { ig: 9, angle: 'A', format: 'classic' }),
      draft('b', { ig: 6, angle: 'B', format: 'list3', category: 'saju' }),
      draft('c', { ig: 8, angle: 'B', format: 'send_to', category: 'astrology' }),
      draft('d', { ig: 7, angle: 'B', format: 'myth_fact', category: 'calendar' }),
    ]
    const t = selectVisualTargets(drafts, one)
    expect(t.carouselIds).toEqual(['d']) // 선호 포맷 중 점수 최고
    expect(t.reelIds).toEqual(['a']) // 남은 것 중 점수 최고
  })

  it('선호 포맷이 없으면 점수 순으로 캐러셀, 그다음이 릴스', () => {
    const drafts = [
      draft('a', { ig: 5 }),
      draft('b', { ig: 9, category: 'saju' }),
      draft('c', { ig: 7, category: 'zodiac' }),
    ]
    const t = selectVisualTargets(drafts, one)
    expect(t.carouselIds).toEqual(['b'])
    expect(t.reelIds).toEqual(['c'])
  })

  it('IG 발행됨 · 반려 · 이미 slides/video · 제외 목록(마커) 초안은 고르지 않는다', () => {
    const drafts = [
      draft('pub', { ig: 10, igPublished: true }),
      draft('rej', { ig: 10, status: 'rejected' }),
      draft('vid', { ig: 10, videoUrl: 'https://blob.test/x.mp4', videoKind: 'kenburns' }),
      draft('mark', { ig: 10 }),
      draft('ok1', { ig: 2, category: 'saju' }),
      draft('ok2', { ig: 1, category: 'zodiac' }),
    ]
    const t = selectVisualTargets(
      drafts,
      { carousels: 1, reels: 2 },
      { excludeIds: new Set(['mark']) }
    )
    expect(t.carouselIds).toEqual(['ok1'])
    // 'vid' 가 이미 그날 릴스 1개로 카운트 ⇒ 남은 1개만.
    expect(t.reelIds).toEqual(['ok2'])
  })

  it('그날 이미 만든 만큼은 뺀다 — 재실행이 대상을 늘리지 않는다(멱등)', () => {
    const drafts = [
      draft('car', {
        ig: 3,
        slides: [{ kind: 'cover', heading: 'x' }],
        slideImageUrls: ['/a', '/b'],
      }),
      draft('reel', { ig: 4, videoUrl: 'https://blob.test/r.mp4', videoKind: 'kinetic' }),
      draft('x', { ig: 9, category: 'saju' }),
    ]
    expect(selectVisualTargets(drafts, one)).toEqual({ carouselIds: [], reelIds: [] })
    expect(selectVisualTargets(drafts, { carousels: 2, reels: 1 }).carouselIds).toEqual(['x'])
  })

  it('비트만 있고 영상이 없는 초안(지난 렌더 실패)은 이어서 렌더 — 새 릴스 대상은 늘리지 않음', () => {
    const drafts = [
      draft('beats', { ig: 1, beats: GOOD_BEATS.beats }),
      draft('top', { ig: 9, category: 'saju' }),
    ]
    const t = selectVisualTargets(drafts, { carousels: 0, reels: 1 })
    expect(t.reelIds).toEqual(['beats'])
    expect(selectVisualTargets(drafts, { carousels: 0, reels: 0 }).reelIds).toEqual([])
  })

  it('같은 소재(cardName)는 하루 한 비주얼 — 타로 A/B 가 같은 카드면 릴스는 다른 소재 (점수가 낮아도)', () => {
    // 2026-12-16 리뷰: IG 3건이 같은 타로 카드 두 번이 되던 경우.
    const drafts = [
      draft('series', {
        ig: 6,
        category: 'zodiac',
        series: 'y2027',
        seriesSlug: 'rat',
        cardName: '2027 Fire Goat year for Rat-year people',
      }),
      draft('tarotA', { ig: 9, category: 'tarot' }),
      draft('tarotB', { ig: 7, category: 'tarot', angle: 'B', format: 'myth_fact' }),
      draft('sajuA', { ig: 5, category: 'saju', cardName: 'Water-Snake day (癸巳)' }),
    ]
    const t = selectVisualTargets(drafts, { carousels: 2, reels: 1 })
    expect(t.carouselIds).toEqual(['series', 'tarotB'])
    expect(t.reelIds).toEqual(['sajuA'])
    // 소재가 하나뿐이면(다른 선택지 없음) 같은 소재라도 고른다 — 비주얼이 비지 않게.
    const only = selectVisualTargets([draft('x1', { ig: 9 }), draft('x2', { ig: 3 })], one)
    expect(only).toEqual({ carouselIds: ['x1'], reelIds: ['x2'] })
  })

  it('지난 실행에서 이미 비주얼이 붙은 소재는 뒤로 미룬다', () => {
    const drafts = [
      draft('done', {
        ig: 3,
        slides: [{ kind: 'cover', heading: 'x' }],
        slideImageUrls: ['/a', '/b'],
      }),
      draft('same', { ig: 9 }),
      draft('other', { ig: 2, category: 'saju', cardName: 'Water-Snake day (癸巳)' }),
    ]
    expect(selectVisualTargets(drafts, { carousels: 2, reels: 0 }).carouselIds).toEqual(['other'])
  })

  it('점수 동점이면 릴스는 캐러셀과 다른 카테고리를 먼저', () => {
    const drafts = [
      draft('t1', { ig: 5, category: 'tarot', angle: 'B', format: 'myth_fact' }),
      draft('t2', { ig: 5, category: 'tarot' }),
      draft('s1', { ig: 5, category: 'saju' }),
    ]
    const t = selectVisualTargets(drafts, one)
    expect(t.carouselIds).toEqual(['t1'])
    expect(t.reelIds).toEqual(['s1'])
  })

  it('개수 0 이면 아무것도 고르지 않는다', () => {
    expect(selectVisualTargets([draft('a', { ig: 9 })], { carousels: 0, reels: 0 })).toEqual({
      carouselIds: [],
      reelIds: [],
    })
  })
})

/* ===================== 검증 ===================== */

describe('validateSlides', () => {
  it('커버 + 디테일 3장 → 코드가 고정 CTA 장을 마지막에 붙인다(5장)', () => {
    const slides = validateSlides(clone(GOOD_SLIDES), TAROT_DETAILS)!
    expect(slides).toHaveLength(5)
    expect(slides[0]).toEqual({ kind: 'cover', heading: GOOD_SLIDES.slides[0].heading })
    expect(slides.slice(1, 4).every((s) => s.kind === 'detail' && s.body)).toBe(true)
    expect(slides[4]).toEqual({ kind: 'cta', heading: CAROUSEL_CTA_HEADING })
    expect(CAROUSEL_CTA_HEADING).toBe('free reading — link in bio')
  })

  it('배열 그대로도 받고, Claude 가 쓴 CTA 장은 버리고 코드 CTA 로 바꾼다', () => {
    const raw = [
      ...clone(GOOD_SLIDES.slides),
      { kind: 'cta', heading: 'Book now at destinypal dot com' },
    ]
    const slides = validateSlides(raw, TAROT_DETAILS)!
    expect(slides).toHaveLength(5)
    expect(slides[4].heading).toBe(CAROUSEL_CTA_HEADING)
  })

  it('디테일 3~5장 — 2장·6장은 거절, 5장(총 7장)은 허용', () => {
    const base = clone(GOOD_SLIDES.slides)
    expect(validateSlides({ slides: base.slice(0, 3) }, TAROT_DETAILS)).toBeNull()
    const five = [...base, base[1], base[2]]
    expect(validateSlides({ slides: five }, TAROT_DETAILS)).toHaveLength(7)
    const six = [...five, base[3]]
    expect(validateSlides({ slides: six }, TAROT_DETAILS)).toBeNull()
  })

  it('길이 규칙 — 커버 ≤ 60, 디테일 제목 ≤ 70, 본문 1~180, 커버는 잘린 문장 X', () => {
    const mk = (i: number, patch: Record<string, unknown>) => {
      const s = clone(GOOD_SLIDES)
      Object.assign(s.slides[i], patch)
      return s
    }
    expect(validateSlides(mk(0, { heading: `Tower ${'x'.repeat(60)}` }), TAROT_DETAILS)).toBeNull()
    expect(validateSlides(mk(0, { heading: 'The Tower, reversed…' }), TAROT_DETAILS)).toBeNull()
    expect(validateSlides(mk(0, { heading: 'The Tower, reversed:' }), TAROT_DETAILS)).toBeNull()
    expect(validateSlides(mk(1, { heading: `Tower ${'x'.repeat(70)}` }), TAROT_DETAILS)).toBeNull()
    expect(validateSlides(mk(1, { body: `upheaval ${'y'.repeat(180)}` }), TAROT_DETAILS)).toBeNull()
    expect(validateSlides(mk(1, { body: '' }), TAROT_DETAILS)).toBeNull()
    expect(validateSlides(mk(0, { kind: 'title' }), TAROT_DETAILS)).toBeNull()
  })

  it('디테일 장마다 소재 디테일 토큰이 그대로(대소문자 무시) 들어가야 한다', () => {
    const s = clone(GOOD_SLIDES)
    s.slides[3] = {
      kind: 'detail',
      heading: 'Small repairs, big relief',
      body: 'Fix one crack today.',
    }
    expect(validateSlides(s, TAROT_DETAILS)).toBeNull()
    s.slides[3].body = 'Fix one crack today; the AWAKENING is quieter than you think.'
    expect(validateSlides(s, TAROT_DETAILS)).not.toBeNull()
  })

  it.each([
    ['URL', 'See https://example.org for the upheaval.'],
    ['맨 도메인', 'More upheaval notes at destinypal.com today.'],
    ['핸들', 'Ask @someone about the upheaval.'],
    ['해시태그', 'The upheaval is real #tarot'],
    ['이모지', 'The upheaval is real 🔥'],
    ['한글', '오늘의 upheaval 이야기'],
    ['브랜드', 'Upheaval energy, TikTok style.'],
    ['인물/사진', 'A photo of the upheaval.'],
    ['지어낸 수치', '93% of people feel the upheaval today.'],
    ['출생정보 요청', 'Share your birth time to see the upheaval.'],
    ['둠 워드', 'The upheaval means you are doomed.'],
    ['금지 클리셰', 'Plot twist: the upheaval helps.'],
    ['띠궁합', 'Upheaval and zodiac animal compatibility for rats.'],
  ])('%s 이 들어가면 전체 거절', (_name, body) => {
    const s = clone(GOOD_SLIDES)
    s.slides[1].body = body
    expect(validateSlides(s, TAROT_DETAILS)).toBeNull()
  })

  it('r9: ALL CAPS 제목(커버·디테일)은 거절 — 카드가 줄이다 낱말 경계에서 자르면 다른 문장이 된다', () => {
    const mk = (i: number, heading: string) => {
      const s = clone(GOOD_SLIDES)
      s.slides[i].heading = heading
      return s
    }
    // r8 검증의 공격 문장: 검사는 지나지만 카드가 'THE BONUS IS YOURS…' 로 자른다
    expect(
      validateSlides(
        mk(1, 'UPHEAVAL MOMENTUM MAMMOTH, THE BONUS IS YOURS TO EARN WOW'),
        TAROT_DETAILS
      )
    ).toBeNull()
    expect(validateSlides(mk(1, 'THE TOWER CRACKS SLOWLY'), TAROT_DETAILS)).toBeNull()
    expect(validateSlides(mk(0, 'THE TOWER, REVERSED: THE SHAKE-UP'), TAROT_DETAILS)).toBeNull()
    // 대문자가 대부분이면(70% 이상) ALL CAPS 로 본다
    expect(validateSlides(mk(1, 'THE TOWER CRACKS slowly'), TAROT_DETAILS)).toBeNull()
    // 약어·로마 숫자 몇 자는 괜찮다
    expect(validateSlides(mk(1, 'The tower (XVI) cracks slowly'), TAROT_DETAILS)).not.toBeNull()
    expect(validateSlides(mk(0, 'The Tower, reversed: OK to steer'), TAROT_DETAILS)).not.toBeNull()
  })

  it('객체/배열이 아니면 null', () => {
    expect(validateSlides(null, TAROT_DETAILS)).toBeNull()
    expect(validateSlides('slides', TAROT_DETAILS)).toBeNull()
    expect(validateSlides({ slides: [1, 2, 3, 4] }, TAROT_DETAILS)).toBeNull()
  })
})

describe('invented sky facts and predictions (review probe)', () => {
  // 옛 별자리 소재: 'natal chart' · 'transits' 가 디테일로 들어가 있었다.
  const ASTRO_DETAILS = [
    'Sign spotlight: Sagittarius',
    'Sagittarius',
    'Love',
    'natal chart',
    'transits',
  ]
  const slides = (details: Array<{ heading: string; body: string }>, cover: string) => ({
    slides: [{ kind: 'cover', heading: cover }, ...details.map((d) => ({ kind: 'detail', ...d }))],
  })

  it('planet / house / transit claims and "you will" are rejected', () => {
    expect(
      validateSlides(
        slides(
          [
            {
              heading: 'Sagittarius in love',
              body: 'Venus transits your seventh house this week.',
            },
            {
              heading: 'Sagittarius slows down',
              body: 'Saturn squares your natal Moon until Friday.',
            },
            { heading: 'Sagittarius heart', body: 'Take one honest step toward someone.' },
          ],
          'Mars just walked into your love life'
        ),
        ASTRO_DETAILS
      )
    ).toBeNull()
    expect(
      validateSlides(
        slides(
          [
            { heading: 'Sagittarius in love', body: 'You will hear from an old flame.' },
            { heading: 'Sagittarius slows down', body: 'Rest is part of the plan.' },
            { heading: 'Sagittarius heart', body: 'Take one honest step toward someone.' },
          ],
          'Sagittarius, love is louder today'
        ),
        ASTRO_DETAILS
      )
    ).toBeNull()
    expect(
      validateSlides(
        slides(
          [
            {
              heading: 'Your chart says',
              body: 'The next transits bring a breakup by the weekend.',
            },
            { heading: 'Sagittarius slows down', body: 'Rest is part of the plan.' },
            { heading: 'Sagittarius heart', body: 'Take one honest step toward someone.' },
          ],
          'Sagittarius, love is louder today'
        ),
        ASTRO_DETAILS
      )
    ).toBeNull()
    const beat = (t: string) => ({
      beats: [t, 'Sagittarius slows down', 'Rest is part of it', 'One honest step'].map((text) => ({
        text,
        seconds: 2.2,
      })),
    })
    expect(validateBeats(beat('You will get a raise this week'))).toBeNull()
    expect(validateBeats(beat("You'll get a raise this week"))).toBeNull()
    expect(validateBeats(beat('Saturn transits your tenth house'))).toBeNull()
    expect(validateBeats(beat('Mercury retrograde starts now'))).toBeNull()
    expect(validateBeats(beat('Sagittarius, love is louder'))).not.toBeNull()
  })

  it('generic words are not engine details: natal / chart / transits / also / actually …', () => {
    expect(
      visualDetailTokens(['natal chart', 'transits', 'also actually thing rest start'])
    ).toEqual([])
    expect(visualDetailTokens(ASTRO_DETAILS).sort()).toEqual(['love', 'sagittarius'])
    // 디테일 장이 일반어만 쓰면 탈락
    expect(
      validateSlides(
        slides(
          [
            { heading: 'Read your natal chart', body: 'The transits are actually a thing.' },
            { heading: 'Sagittarius slows down', body: 'Rest is part of the plan.' },
            { heading: 'Sagittarius heart', body: 'Take one honest step toward someone.' },
          ],
          'Sagittarius, love is louder today'
        ),
        ASTRO_DETAILS
      )
    ).toBeNull()
  })
})

describe('validateBeats', () => {
  it('비트 4~6개, 합 8~12초면 그대로(0.1초 단위)', () => {
    const beats = validateBeats(clone(GOOD_BEATS))!
    expect(beats.map((b) => b.text)).toEqual(GOOD_BEATS.beats.map((b) => b.text))
    expect(beats.map((b) => b.seconds)).toEqual([2.0, 2.2, 2.4, 1.8, 1.6])
  })

  it('합이 범위 밖이면 8~12초로 비례 조정한다', () => {
    const short = validateBeats({
      beats: [1, 2, 3, 4].map((i) => ({ text: `upheaval beat ${i}`, seconds: 1.5 })),
    })!
    expect(short.map((b) => b.seconds)).toEqual([2, 2, 2, 2])
    const long = validateBeats(
      [1, 2, 3, 4, 5, 6].map((i) => ({ text: `beat ${i}`, seconds: '3.0' }))
    )!
    expect(long.reduce((a, b) => a + b.seconds, 0)).toBeCloseTo(12, 6)
    for (const b of long) expect(b.seconds).toBe(2)
  })

  it('반올림 후에도 합은 8~12초, 각 비트는 1.2~3.0초', () => {
    const beats = validateBeats({
      beats: [
        { text: 'a one', seconds: 1.27 },
        { text: 'b two', seconds: 2.63 },
        { text: 'c three', seconds: 2.04 },
        { text: 'd four', seconds: 2.11 },
      ],
    })!
    const total = beats.reduce((a, b) => a + b.seconds, 0)
    expect(total).toBeGreaterThanOrEqual(8 - 1e-9)
    expect(total).toBeLessThanOrEqual(12 + 1e-9)
    for (const b of beats) {
      expect(b.seconds).toBeGreaterThanOrEqual(1.2)
      expect(b.seconds).toBeLessThanOrEqual(3.0)
      expect(Math.round(b.seconds * 10)).toBeCloseTo(b.seconds * 10, 6)
    }
  })

  it('조정해도 비트가 1.2~3.0초 밖이면 거절', () => {
    expect(
      validateBeats({
        beats: [
          { text: 'a', seconds: 0.5 },
          { text: 'b', seconds: 3 },
          { text: 'c', seconds: 3 },
          { text: 'd', seconds: 3 },
        ],
      })
    ).toBeNull()
  })

  it('개수·단어 수·글자 수·초 형식·문구 규칙 위반은 거절', () => {
    const b = (texts: string[], seconds = 2.5) => ({
      beats: texts.map((text) => ({ text, seconds })),
    })
    expect(validateBeats(b(['a', 'b', 'c']))).toBeNull()
    expect(validateBeats(b(['a', 'b', 'c', 'd', 'e', 'f', 'g'], 1.5))).toBeNull()
    expect(
      validateBeats(b(['one two three four five six seven eight nine', 'b', 'c', 'd']))
    ).toBeNull()
    expect(validateBeats(b([`${'x'.repeat(61)}`, 'b', 'c', 'd']))).toBeNull()
    expect(
      validateBeats({ beats: [1, 2, 3, 4].map(() => ({ text: 'ok', seconds: 'soon' })) })
    ).toBeNull()
    expect(validateBeats(b(['visit destinypal.com', 'b', 'c', 'd']))).toBeNull()
    expect(validateBeats(b(['#tarot today', 'b', 'c', 'd']))).toBeNull()
    expect(validateBeats(b(['you are doomed', 'b', 'c', 'd']))).toBeNull()
    expect(validateBeats(null)).toBeNull()
  })

  it('r9: ALL CAPS 비트는 거절(다음 후보)', () => {
    const b = (first: string) => ({
      beats: [first, 'b', 'c', 'd'].map((text) => ({ text, seconds: 2.5 })),
    })
    expect(validateBeats(b('NOTE YOUR SYMPTOMS OF OVERWORK'))).toBeNull()
    expect(validateBeats(b('LEAVE A NOTE BELOW today'))).toBeNull()
    expect(validateBeats(b('Rest. Then DO IT.'))).not.toBeNull()
    expect(validateBeats(b('OK'))).not.toBeNull()
  })

  it('allCaps — 대소문자 있는 글자 4개 이상 중 70% 이상이 대문자', () => {
    expect(allCaps('THE BONUS IS YOURS TO EARN')).toBe(true)
    expect(allCaps('MAMMOTH MOMENTUM, THE BONUS IS YOURS TO EARN wow')).toBe(true)
    expect(allCaps('WOW, RATS!')).toBe(true)
    expect(allCaps('Rest. Then DO IT.')).toBe(false)
    expect(allCaps('The Tower (XVI)')).toBe(false)
    expect(allCaps('OK')).toBe(false)
    expect(allCaps('Ox')).toBe(false)
    expect(allCaps('2027')).toBe(false)
    expect(allCaps('')).toBe(false)
  })

  it('이모지를 지워도 남는 보이지 않는 조각(변형 선택자·ZWJ·키캡·피부색)도 이모지로 거절', () => {
    const b = (first: string) => ({
      beats: [first, 'b', 'c', 'd'].map((text) => ({ text, seconds: 2.5 })),
    })
    expect(validateBeats(b('Rest today \ufe0f'))).toBeNull()
    expect(validateBeats(b('Step 1\ufe0f\u20e3 first'))).toBeNull()
    expect(validateBeats(b('Breathe\u200d slowly'))).toBeNull()
    expect(validateBeats(b('Wave \u{1f3fd} hello'))).toBeNull()
    expect(validateBeats(b('Rest today'))).not.toBeNull()
  })
})

/* ===================== 프롬프트 ===================== */

describe('prompts', () => {
  it('시스템 프롬프트는 정적(캐러셀·릴스 공용) — 날짜·소재 없음, URL 없음', () => {
    expect(VISUAL_SYSTEM_PROMPT).toContain('TASK carousel')
    expect(VISUAL_SYSTEM_PROMPT).toContain('TASK reel')
    expect(VISUAL_SYSTEM_PROMPT).not.toMatch(/https?:\/\/|\.com\b/)
    expect(VISUAL_SYSTEM_PROMPT).not.toContain('Tower')
    expect(VISUAL_SYSTEM_PROMPT).toMatch(/never describe or ask for images.*people, faces/i)
  })

  it('user 프롬프트에 소재 디테일을 그대로, 디테일 단어, 과제·포맷 뼈대를 싣고 태그 경계를 무력화한다', () => {
    const d = draft('p', {
      angle: 'B',
      format: 'list3',
      hook: 'Three <signs> the tower is talking',
      subjectDetails: ['upheaval', 'sudden change', 'revelation'],
    })
    const c = buildCarouselPrompt(d)
    expect(c.startsWith('TASK: carousel')).toBe(true)
    expect(c).toContain('format: list3')
    expect(c).toContain('name: The Tower (reversed)')
    expect(c).toContain('- sudden change')
    expect(c).toMatch(/<detail_words>.*tower.*upheaval.*<\/detail_words>/)
    expect(c).toContain('Three ＜signs＞ the tower is talking')
    expect(c).not.toContain('<signs>')
    const r = buildReelPrompt(d)
    expect(r.startsWith('TASK: reel')).toBe(true)
    expect(r).toContain('- revelation')
  })
})

/* ===================== 실행 ===================== */

function todayDrafts(): SocialPostDraft[] {
  return [
    draft('car', {
      ig: 6,
      angle: 'B',
      format: 'list3',
      category: 'saju',
      cardName: 'Fire Horse day (丙午)',
      cardImage: `/api/social/card?v=saju&t=x&h=y&lang=en&g=${encodeURIComponent('丙午')}&bg=${encodeURIComponent(BG)}`,
      subjectDetails: ['upheaval', 'sudden change', 'revelation', 'awakening'],
    }),
    draft('reel', { ig: 9 }),
    draft('rest', { ig: 2, category: 'zodiac' }),
  ]
}

describe('renderDailyVisuals', () => {
  const far = () => Date.now() + 250_000
  // 아래 시나리오는 캐러셀 1 + 릴스 1(기본과 같다 — env 로 고정). 캐러셀 2 는 'IG 3 — 릴스 1 + 캐러셀 2' 에서.
  beforeEach(() => {
    process.env.SOCIAL_IG_CAROUSELS = '1'
  })

  it('둘 다 off + 레거시 영상 off ⇒ 아무것도 안 함(초안 조회·Claude 0)', async () => {
    process.env.SOCIAL_IG_CAROUSELS = 'off'
    process.env.SOCIAL_KINETIC_REELS = 'off'
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(r).toEqual({
      carousels: 0,
      kineticReels: 0,
      kenBurnsReels: 0,
      skipped: ['disabled'],
      usd: 0,
    })
    expect(h.getDrafts).not.toHaveBeenCalled()
    expect(h.callJson).not.toHaveBeenCalled()
  })

  it('full: 캐러셀 1(슬라이드 JPEG + 코드 CTA) + 키네틱 릴스 1, 같은 정적 시스템 프롬프트로 visual 호출 2회', async () => {
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(r.carousels).toBe(1)
    expect(r.kineticReels).toBe(1)
    expect(r.kenBurnsReels).toBe(0)
    // visual 2 × 0.04 + 묶음 안전 검사 2 × 0.01.
    expect(r.usd).toBeCloseTo(0.1, 6)

    expect(callsOf('visual')).toHaveLength(2)
    for (const req of callsOf('visual')) expect(req.systemPrompt).toBe(VISUAL_SYSTEM_PROMPT)
    // 묶음마다 안전 검사 1회 (같은 하드 제로 목록의 시스템 프롬프트, 장·비트 문구 전부 + 플랫폼).
    const safety = callsOf('safety')
    expect(safety).toHaveLength(2)
    expect(h.callJson).toHaveBeenCalledTimes(4)
    for (const req of safety) {
      expect(req.systemPrompt).toBe(SAFETY_SYSTEM_PROMPT)
      expect(req.label).toBe('social-safety-visual')
      expect(req.userPrompt).toContain('"platform":"instagram"')
    }
    const carSafety = safety.find((q) => q.userPrompt.includes('"visual":"carousel"'))!
    expect(carSafety.userPrompt).toContain('Revelation without the drama')
    expect(carSafety.userPrompt).toContain('Fix one crack today')
    expect(carSafety.userPrompt).not.toContain(CAROUSEL_CTA_HEADING)
    const reelSafety = safety.find((q) => q.userPrompt.includes('"visual":"reel"'))!
    expect(reelSafety.userPrompt).toContain('Upheaval you can see coming')

    const car = store.find((d) => d.id === 'car')!
    expect(car.slides).toHaveLength(5)
    expect(car.slides![4]).toEqual({ kind: 'cta', heading: CAROUSEL_CTA_HEADING })
    expect(car.slideImageUrls).toHaveLength(5)
    car.slideImageUrls!.forEach((u, i) => {
      const q = new URLSearchParams(u.split('?')[1])
      expect(u.startsWith('/api/social/card?')).toBe(true)
      expect(q.get('s')).toBe('slide')
      expect(q.get('fmt')).toBe('jpg')
      expect(q.get('i')).toBe(String(i + 1))
      expect(q.get('n')).toBe('5')
      expect(q.get('v')).toBe('saju')
      // 카드의 글리프·AI 배경(이미 만든 것)을 그대로 재사용 — 새 생성 없음.
      expect(q.get('g')).toBe('丙午')
      expect(q.get('bg')).toBe(BG)
    })
    expect(car.videoUrl).toBeUndefined()

    const reel = store.find((d) => d.id === 'reel')!
    expect(reel.beats).toHaveLength(5)
    expect(reel.videoKind).toBe('kinetic')
    expect(reel.videoUrl).toBe(`https://blob.test/social/reel/${DATE}-reel-kinetic.mp4`)
    const kin = h.renderKinetic.mock.calls[0][0]
    expect(kin.seconds).toEqual([2.0, 2.2, 2.4, 1.8, 1.6])
    expect(kin.frameUrls).toHaveLength(5)
    for (const u of kin.frameUrls as string[]) {
      expect(u.startsWith('http://localhost:3000/api/social/card?s=beat')).toBe(true)
    }
    expect(h.renderCard).not.toHaveBeenCalled()
    expect(store.find((d) => d.id === 'rest')!.slides).toBeUndefined()
  })

  it.each(['lean', 'off'] as const)(
    '%s ⇒ Claude 호출 0 — 캐러셀 없음, 릴스 대상은 Ken Burns(force) 로',
    async (mode) => {
      h.getBudget.mockResolvedValue({ mode })
      useStore(todayDrafts())
      const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
      expect(h.callJson).not.toHaveBeenCalled()
      expect(r.carousels).toBe(0)
      expect(r.kineticReels).toBe(0)
      expect(r.kenBurnsReels).toBe(1)
      expect(r.skipped).toContain(`llm_${mode}`)
      expect(h.renderKinetic).not.toHaveBeenCalled()
      expect(h.renderCard).toHaveBeenCalledWith(
        expect.objectContaining({ force: true, draftId: 'reel', date: DATE })
      )
      expect(store.find((d) => d.id === 'car')!.slides).toBeUndefined()
      expect(store.find((d) => d.id === 'reel')!.videoKind).toBe('kenburns')
    }
  )

  it('키네틱 렌더 실패 ⇒ Ken Burns 폴백(force: true) ⇒ videoKind kenburns, 비트는 보존', async () => {
    h.renderKinetic.mockResolvedValue(null)
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(h.renderCard).toHaveBeenCalledTimes(1)
    const call = h.renderCard.mock.calls[0][0]
    expect(call.force).toBe(true)
    expect(call.draftId).toBe('reel')
    expect(call.cardImageUrl).toBe('http://localhost:3000/cards/major/16.png')
    expect(r.kineticReels).toBe(0)
    expect(r.kenBurnsReels).toBe(1)
    const reel = store.find((d) => d.id === 'reel')!
    expect(reel.videoKind).toBe('kenburns')
    expect(reel.beats).toHaveLength(5)
    expect(r.skipped.some((s) => s.startsWith('kinetic_render_failed'))).toBe(true)
  })

  it('릴스 LLM 실패(검증 탈락) ⇒ 키네틱 렌더 없이 Ken Burns 폴백', async () => {
    llmOutputs.reel = { beats: [{ text: 'too few', seconds: 2 }] }
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(h.renderKinetic).not.toHaveBeenCalled()
    expect(h.renderCard).toHaveBeenCalledWith(expect.objectContaining({ force: true }))
    expect(r.kenBurnsReels).toBe(1)
    expect(r.skipped.some((s) => s.startsWith('reel_invalid_json'))).toBe(true)
    // 실패한 호출 비용도 리포트에 합산 (캐러셀 0.04 + 캐러셀 안전 검사 0.01 + 실패한 릴스 0.03).
    expect(r.usd).toBeCloseTo(0.08, 6)
  })

  it('Ken Burns 폴백까지 실패하면 초안은 이미지 발행 그대로(영상 없음)', async () => {
    h.renderKinetic.mockResolvedValue(null)
    h.renderCard.mockResolvedValue(null)
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(r.kenBurnsReels).toBe(0)
    expect(store.find((d) => d.id === 'reel')!.videoUrl).toBeUndefined()
    expect(r.skipped.some((s) => s.startsWith('reel_fallback_failed'))).toBe(true)
  })

  it('캐러셀 LLM 검증 탈락 ⇒ 슬라이드 저장 안 함(다음 실행이 다시 시도)', async () => {
    llmOutputs.carousel = { slides: [{ kind: 'cover', heading: 'Only a cover' }] }
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(r.carousels).toBe(0)
    expect(store.find((d) => d.id === 'car')!.slides).toBeUndefined()
    expect(r.skipped.some((s) => s.startsWith('carousel_invalid_json'))).toBe(true)
  })

  it('IG 미설정 ⇒ Claude·렌더 0 (실을 곳 없는 비주얼에 예산을 쓰지 않음)', async () => {
    h.igConfigured.mockReturnValue(false)
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(h.callJson).not.toHaveBeenCalled()
    expect(h.renderKinetic).not.toHaveBeenCalled()
    expect(h.renderCard).not.toHaveBeenCalled()
    expect(r.skipped).toContain('instagram_not_configured')
  })

  it('마감 임박(45초 이내) ⇒ 새 Claude 호출도 ffmpeg 도 시작하지 않는다', async () => {
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: Date.now() + 20_000 })
    expect(h.callJson).not.toHaveBeenCalled()
    expect(h.renderKinetic).not.toHaveBeenCalled()
    expect(h.renderCard).not.toHaveBeenCalled()
    expect(r.skipped.some((s) => s.startsWith('deadline_llm'))).toBe(true)
  })

  it('재실행(이미 slides·video 있음) ⇒ Claude·렌더 0 — 멱등', async () => {
    useStore(todayDrafts())
    await renderDailyVisuals(DATE, { deadlineMs: far() })
    vi.clearAllMocks()
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(h.callJson).not.toHaveBeenCalled()
    expect(h.renderKinetic).not.toHaveBeenCalled()
    expect(h.renderCard).not.toHaveBeenCalled()
    expect(r).toMatchObject({ carousels: 0, kineticReels: 0, kenBurnsReels: 0, usd: 0 })
  })

  it('비트는 있고 영상만 없던 초안 ⇒ 비트를 다시 사지 않고 렌더 — 렌더 전 안전 검사만 다시', async () => {
    useStore([draft('resume', { ig: 3, beats: GOOD_BEATS.beats })])
    process.env.SOCIAL_IG_CAROUSELS = 'off'
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(callsOf('visual')).toHaveLength(0)
    expect(callsOf('safety')).toHaveLength(1)
    expect(h.renderKinetic).toHaveBeenCalledTimes(1)
    expect(r.kineticReels).toBe(1)
  })

  it('IG 발행 마커가 있는 초안은 비주얼 대상에서 뺀다', async () => {
    h.readMarkers.mockResolvedValue(new Map([['reel:instagram', { externalId: 'ig-9' }]]))
    useStore(todayDrafts())
    await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(store.find((d) => d.id === 'reel')!.videoUrl).toBeUndefined()
    expect(store.find((d) => d.id === 'rest')!.videoKind).toBe('kinetic')
  })

  it('레거시 SOCIAL_VIDEO=on ⇒ Claude 없이 IG 상위 N(platformDailyLimit)만 Ken Burns, 이번 대상·캐러셀 초안 제외', async () => {
    process.env.SOCIAL_IG_CAROUSELS = 'off'
    process.env.SOCIAL_KINETIC_REELS = 'off'
    h.videoConfigured.mockReturnValue(true)
    h.dailyLimit.mockReturnValue(2)
    useStore([
      draft('top', { ig: 9 }),
      draft('second', { ig: 7, category: 'saju' }),
      draft('third', { ig: 5, category: 'zodiac' }),
      draft('slides', {
        ig: 10,
        category: 'astrology',
        slides: [{ kind: 'cover', heading: 'x' }],
        slideImageUrls: ['/a', '/b'],
      }),
    ])
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(h.callJson).not.toHaveBeenCalled()
    expect(h.renderCard.mock.calls.map((c) => c[0].draftId)).toEqual(['top', 'second'])
    for (const [p] of h.renderCard.mock.calls) expect(p.force).toBeUndefined()
    expect(r.kenBurnsReels).toBe(2)
    expect(store.find((d) => d.id === 'third')!.videoUrl).toBeUndefined()
  })

  it('초안이 없으면 no_drafts', async () => {
    useStore([])
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(r.skipped).toEqual(['no_drafts'])
    expect(h.callJson).not.toHaveBeenCalled()
  })
})

describe('IG 3 — 릴스 1 + 캐러셀 2 (SOCIAL_IG_CAROUSELS=2 · 시리즈 캐러셀 먼저)', () => {
  const two = { carousels: 2, reels: 1 }

  it('시리즈 초안이 점수와 무관하게 첫 캐러셀, 둘째는 각도 B list3/myth_fact/save_for_later, 릴스는 남은 최고점', () => {
    const drafts = [
      draft('top', { ig: 10, angle: 'A', format: 'classic' }),
      draft('b-list', { ig: 5, angle: 'B', format: 'list3', category: 'saju' }),
      draft('series', {
        ig: 1,
        category: 'zodiac',
        series: 'week12',
        seriesSlug: 'tiger',
      }),
      draft('low', { ig: 2, category: 'calendar' }),
    ]
    const t = selectVisualTargets(drafts, two)
    expect(t.carouselIds).toEqual(['series', 'b-list'])
    expect(t.reelIds).toEqual(['top'])
  })

  it('renderDailyVisuals (env 없음) ⇒ 기본 캐러셀 1(시리즈) + 키네틱 릴스 1 = visual 호출 2회 — 나머지 한 칸은 ink 단일 이미지', async () => {
    delete process.env.SOCIAL_IG_CAROUSELS
    useStore([
      ...todayDrafts(),
      draft('series', {
        ig: 1,
        category: 'zodiac',
        series: 'week12',
        seriesSlug: 'tiger',
      }),
    ])
    const r = await renderDailyVisuals(DATE, { deadlineMs: Date.now() + 250_000 })
    expect(r.carousels).toBe(1)
    expect(r.kineticReels).toBe(1)
    expect(callsOf('visual')).toHaveLength(2)
    expect(callsOf('safety')).toHaveLength(2)
    expect(store.find((d) => d.id === 'series')!.slides).toHaveLength(5)
    expect(store.filter((d) => d.slides?.length)).toHaveLength(1)
    // 릴스는 캐러셀이 아닌 초안 하나 — 한 초안에 두 비주얼은 없다.
    const kinetic = store.filter((d) => d.videoKind === 'kinetic')
    expect(kinetic).toHaveLength(1)
    expect(kinetic[0].id).not.toBe('series')
  })

  it('renderDailyVisuals (SOCIAL_IG_CAROUSELS=2) ⇒ 캐러셀 2 + 키네틱 릴스 1 = visual 호출 3회, 이미지·영상 모델 호출 없음', async () => {
    process.env.SOCIAL_IG_CAROUSELS = '2'
    useStore([
      ...todayDrafts(),
      draft('series', {
        ig: 1,
        category: 'zodiac',
        series: 'week12',
        seriesSlug: 'tiger',
      }),
    ])
    const r = await renderDailyVisuals(DATE, { deadlineMs: Date.now() + 250_000 })
    expect(r.carousels).toBe(2)
    expect(r.kineticReels).toBe(1)
    // visual 3 + 묶음 안전 검사 3 (kind safety) — 이미지·영상 모델 호출 없음.
    expect(callsOf('visual')).toHaveLength(3)
    expect(callsOf('safety')).toHaveLength(3)
    expect(h.callJson).toHaveBeenCalledTimes(6)
    expect(store.find((d) => d.id === 'series')!.slides).toHaveLength(5)
    expect(store.find((d) => d.id === 'car')!.slides).toHaveLength(5)
    expect(store.find((d) => d.id === 'reel')!.videoKind).toBe('kinetic')
    // 렌더는 코드(카드 라우트 + ffmpeg) — 슬라이드 URL 은 우리 카드 라우트.
    for (const u of store.find((d) => d.id === 'series')!.slideImageUrls ?? []) {
      expect(u.startsWith('/api/social/card?')).toBe(true)
    }
  })

  it('IG 반복 가드가 뺄 시리즈 초안엔 캐러셀을 만들지 않는다 — 캐러셀은 IG 가 올릴 수 있는 초안으로', async () => {
    delete process.env.SOCIAL_IG_CAROUSELS
    useStore([
      ...todayDrafts(),
      draft('series', {
        ig: 1,
        category: 'zodiac',
        series: 'week12',
        seriesSlug: 'tiger',
      }),
    ])
    h.repeatBlocked.mockResolvedValue(new Set(['series']))
    const r = await renderDailyVisuals(DATE, { deadlineMs: Date.now() + 250_000 })
    expect(h.repeatBlocked).toHaveBeenCalledWith(
      DATE,
      expect.any(Array),
      expect.any(Map),
      'instagram'
    )
    expect(store.find((d) => d.id === 'series')!.slides).toBeUndefined()
    expect(store.find((d) => d.id === 'series')!.videoUrl).toBeUndefined()
    expect(store.find((d) => d.id === 'car')!.slides).toHaveLength(5)
    expect(r.skipped).toContain('repeat:series')
  })

  it('다음 7일 시리즈 캐러셀 — 브리프는 "what it means today" 가 아니라 미래 날짜 뼈대, "today" + 다른 날짜 장은 거절', async () => {
    const week = draft('series', {
      ig: 1,
      category: 'zodiac',
      series: 'week12',
      seriesSlug: 'tiger',
      cardName: 'Week ahead for Tiger-year people (Dec 9-15)',
      subjectDetails: [
        'Tiger-year people: born 1962, 1974, 1986 or 1998',
        'Best day: Fri Dec 11, Fire-Horse day (丙午), three harmony (samhap) with your sign: shared efforts go further',
        'Careful day: Wed Dec 9, Earth-Monkey day (戊申), a direct clash (chung) with your sign: keep plans simple',
      ],
    })
    const prompt = buildCarouselPrompt(week)
    expect(prompt).not.toContain('what it means today')
    expect(prompt).toContain('never write "today"')
    expect(buildReelPrompt(week)).not.toContain('what it means today')
    const year = draft('y', { category: 'zodiac', series: 'y2027', seriesSlug: 'ox' })
    expect(buildCarouselPrompt(year)).toContain('what it means for 2027')

    const slides = (body: string) => ({
      slides: [
        { kind: 'cover', heading: 'Tiger-year people: your week ahead' },
        { kind: 'detail', heading: 'Best day: Fri Dec 11', body },
        { kind: 'detail', heading: 'Tiger focus', body: 'Line up the big ask for the best day.' },
        { kind: 'detail', heading: 'One Tiger step', body: 'Write the ask down tonight.' },
      ],
    })
    delete process.env.SOCIAL_IG_CAROUSELS
    process.env.SOCIAL_KINETIC_REELS = 'off'
    useStore([week])
    // 첫날(Dec 9)이 이름 붙은 날이라 "today" 자체는 되지만, "Best day: Fri Dec 11" 장의 "today" 는 틀렸다.
    llmOutputs.carousel = slides('Today the Tiger energy pulls your way, so make the ask.')
    const bad = await renderDailyVisuals(DATE, { deadlineMs: Date.now() + 250_000 })
    expect(bad.carousels).toBe(0)
    expect(store[0].slides).toBeUndefined()
    useStore([week])
    llmOutputs.carousel = slides('Shared efforts go further on Fri Dec 11.')
    const ok = await renderDailyVisuals(DATE, { deadlineMs: Date.now() + 250_000 })
    expect(ok.carousels).toBe(1)
    expect(store[0].slides).toHaveLength(5)
  })

  it('월요일 12띠 한눈에(week12 · all) 캐러셀은 4장 × 3띠 고정 구조를 브리프에 싣는다', () => {
    const all = draft('all', {
      category: 'zodiac',
      series: 'week12',
      seriesSlug: 'all',
      angle: 'B',
      format: 'list3',
    })
    const p = buildCarouselPrompt(all)
    expect(p).toContain(SERIES_ALL_ANIMALS_CAROUSEL)
    // 다른 시리즈 글(띠 하나)은 일반 포맷 구조.
    const one = buildCarouselPrompt({ ...all, seriesSlug: 'tiger' })
    expect(one).not.toContain(SERIES_ALL_ANIMALS_CAROUSEL)
    // 릴스는 언제나 릴스 구조.
    expect(buildReelPrompt(all)).not.toContain(SERIES_ALL_ANIMALS_CAROUSEL)
  })
})

describe('2026-12-16 verify review 4 — holiday-day rule on slide and beat text', () => {
  const careful = 'Today is a careful day for Monkey-year people'
  const beatsWith = (first: string) => ({
    beats: [
      first,
      'Upheaval you can see coming',
      'Small repairs beat a big collapse',
      'Let it land',
    ].map((text) => ({ text, seconds: 2.2 })),
  })

  it('textProblem / validateBeats / validateSlides take onHoliday (same rule as the draft check)', () => {
    expect(textProblem(careful)).toBeNull()
    expect(textProblem(careful, { onHoliday: true })).toBe('unsafe:holiday_downer')
    expect(
      textProblem('Today, keep it low-key and skip the big talk', { onHoliday: true })
    ).toBeNull()
    expect(validateBeats(beatsWith(careful))).not.toBeNull()
    expect(validateBeats(beatsWith(careful), { onHoliday: true })).toBeNull()
    const s = clone(GOOD_SLIDES) as {
      slides: Array<{ kind: string; heading: string; body?: string }>
    }
    s.slides[0].heading = careful
    expect(validateSlides(s, TAROT_DETAILS)).not.toBeNull()
    expect(validateSlides(s, TAROT_DETAILS, { onHoliday: true })).toBeNull()
  })

  it('a Christmas Day draft: reel beats that call today careful are rejected, the same beats pass on a plain day', async () => {
    const far = () => Date.now() + 250_000
    process.env.SOCIAL_IG_CAROUSELS = 'off'
    llmOutputs.reel = beatsWith(careful)
    const xmas = '2026-12-25'
    useStore([draft('reel', { ig: 9, date: xmas })])
    const r = await renderDailyVisuals(xmas, { deadlineMs: far() })
    expect(h.renderKinetic).not.toHaveBeenCalled()
    expect(r.skipped.some((x) => x.startsWith('reel_invalid_json'))).toBe(true)

    vi.clearAllMocks()
    h.renderKinetic.mockResolvedValue('https://blob.test/social/reel/x-kinetic.mp4')
    useStore([draft('reel', { ig: 9 })])
    const plain = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(plain.kineticReels).toBe(1)
  })
})

describe('LLM safety check on every visual set (the regex is only a backstop)', () => {
  const far = () => Date.now() + 250_000
  beforeEach(() => {
    process.env.SOCIAL_IG_CAROUSELS = '1'
  })

  it('carousel flagged ⇒ no slides, draft marked visualVetoed.carousel, the next pick skips it', async () => {
    process.env.SOCIAL_KINETIC_REELS = 'off'
    llmOutputs.safety = UNSAFE
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(r.carousels).toBe(0)
    expect(r.skipped).toContain('carousel_safety_veto:car')
    const car = store.find((d) => d.id === 'car')!
    expect(car.slides).toBeUndefined()
    expect(car.slideImageUrls).toBeUndefined()
    expect(car.visualVetoed).toEqual({ carousel: 'safety_veto' })
    // 다음 고르기는 다른 초안으로 — 같은 초안에 비주얼·검사 비용을 다시 쓰지 않는다.
    expect(selectVisualTargets(store, { carousels: 1, reels: 0 }).carouselIds).toEqual(['reel'])
  })

  it('reel beats flagged ⇒ no beats saved, no kinetic render, Ken Burns of the checked card image', async () => {
    process.env.SOCIAL_IG_CAROUSELS = 'off'
    llmOutputs.safety = UNSAFE
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(r.skipped).toContain('reel_safety_veto:reel')
    expect(h.renderKinetic).not.toHaveBeenCalled()
    expect(r.kenBurnsReels).toBe(1)
    const reel = store.find((d) => d.id === 'reel')!
    expect(reel.beats).toBeUndefined()
    expect(reel.videoKind).toBe('kenburns')
  })

  it('safety call error ⇒ fail closed: no slides, not marked (the next run may retry)', async () => {
    process.env.SOCIAL_KINETIC_REELS = 'off'
    llmOutputs.safety = { fail: 'error' }
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(r.carousels).toBe(0)
    expect(r.skipped).toContain('carousel_safety_failed:car')
    expect(store.find((d) => d.id === 'car')!.slides).toBeUndefined()
    expect(store.find((d) => d.id === 'car')!.visualVetoed).toBeUndefined()
  })

  it('safety blocked by budget/cap ⇒ no more visual buying this run (Ken Burns for reels)', async () => {
    process.env.SOCIAL_IG_CAROUSELS = 'off'
    process.env.SOCIAL_KINETIC_REELS = '2'
    llmOutputs.safety = { fail: 'budget' }
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    // 첫 릴스만 비트를 샀고 검사가 막힌 뒤 둘째 릴스는 비트를 사지 않는다.
    expect(callsOf('visual')).toHaveLength(1)
    expect(callsOf('safety')).toHaveLength(1)
    expect(r.skipped).toContain('reel_safety_failed:reel')
    expect(r.skipped).toContain('reel_no_safety:car')
    expect(h.renderKinetic).not.toHaveBeenCalled()
    expect(r.kenBurnsReels).toBe(2)
  })

  it('stored beats from an earlier run are re-checked before render; flagged ⇒ Ken Burns', async () => {
    process.env.SOCIAL_IG_CAROUSELS = 'off'
    llmOutputs.safety = UNSAFE
    useStore([draft('resume', { ig: 3, beats: GOOD_BEATS.beats })])
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(callsOf('visual')).toHaveLength(0)
    expect(callsOf('safety')).toHaveLength(1)
    expect(h.renderKinetic).not.toHaveBeenCalled()
    expect(r.kenBurnsReels).toBe(1)
  })

  it('the visual prompt asks plain questions, never comment/reply asks', () => {
    expect(VISUAL_SYSTEM_PROMPT).toContain(
      'never tell readers to comment, reply, DM, tag, share, save, like or follow'
    )
  })
})

describe('reel safety re-check — a passing hiccup does not cost the kinetic reel', () => {
  const far = () => Date.now() + 250_000
  const resume = () => draft('resume', { ig: 3, beats: GOOD_BEATS.beats })
  beforeEach(() => {
    process.env.SOCIAL_IG_CAROUSELS = 'off'
  })

  it('stored beats + safety call error with more runs today ⇒ beats kept, no Ken Burns; the next run renders kinetic', async () => {
    llmOutputs.safety = { fail: 'error' }
    useStore([resume()])
    const r = await renderDailyVisuals(DATE, { deadlineMs: far(), moreRunsToday: true })
    expect(callsOf('visual')).toHaveLength(0)
    expect(callsOf('safety')).toHaveLength(1)
    expect(r.skipped).toContain('reel_safety_failed:resume')
    expect(r.skipped).toContain('reel_safety_retry:resume')
    expect(h.renderKinetic).not.toHaveBeenCalled()
    expect(h.renderCard).not.toHaveBeenCalled()
    expect(r.kenBurnsReels).toBe(0)
    const kept = store.find((d) => d.id === 'resume')!
    expect(kept.videoUrl).toBeUndefined()
    expect(kept.beats).toEqual(GOOD_BEATS.beats)

    // 다음 실행 — 검사가 돌아오면 같은 비트로 키네틱 릴스(비트를 다시 사지 않는다).
    llmOutputs.safety = SAFE
    const next = await renderDailyVisuals(DATE, { deadlineMs: far(), moreRunsToday: false })
    expect(callsOf('visual')).toHaveLength(0)
    expect(next.kineticReels).toBe(1)
    expect(store.find((d) => d.id === 'resume')!.videoKind).toBe('kinetic')
  })

  it('stored beats + safety call error on the last run ⇒ Ken Burns (no later run to wait for)', async () => {
    llmOutputs.safety = { fail: 'error' }
    useStore([resume()])
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(r.skipped).not.toContain('reel_safety_retry:resume')
    expect(h.renderKinetic).not.toHaveBeenCalled()
    expect(r.kenBurnsReels).toBe(1)
    expect(store.find((d) => d.id === 'resume')!.videoKind).toBe('kenburns')
  })

  it('stored beats + a real veto ⇒ Ken Burns even with more runs today', async () => {
    llmOutputs.safety = UNSAFE
    useStore([resume()])
    const r = await renderDailyVisuals(DATE, { deadlineMs: far(), moreRunsToday: true })
    expect(r.skipped).toContain('reel_safety_veto:resume')
    expect(r.kenBurnsReels).toBe(1)
  })

  it('stored beats + safety stopped by budget/cap ⇒ Ken Burns even with more runs today', async () => {
    llmOutputs.safety = { fail: 'budget' }
    useStore([resume()])
    const r = await renderDailyVisuals(DATE, { deadlineMs: far(), moreRunsToday: true })
    expect(r.skipped).toContain('reel_safety_failed:resume')
    expect(r.skipped).not.toContain('reel_safety_retry:resume')
    expect(r.kenBurnsReels).toBe(1)
  })

  it('fresh beats + safety call error with more runs today ⇒ nothing saved, no Ken Burns', async () => {
    llmOutputs.safety = { fail: 'error' }
    useStore([draft('reel', { ig: 9 })])
    const r = await renderDailyVisuals(DATE, { deadlineMs: far(), moreRunsToday: true })
    expect(callsOf('visual')).toHaveLength(1)
    expect(r.skipped).toContain('reel_safety_retry:reel')
    expect(h.renderCard).not.toHaveBeenCalled()
    const d = store.find((x) => x.id === 'reel')!
    expect(d.beats).toBeUndefined() // 검사를 안 지난 비트는 저장하지 않는다
    expect(d.videoUrl).toBeUndefined()
  })

  it('the fixed CTA beat is not sent to the safety check; the other beats are', async () => {
    const beats = [
      ...GOOD_BEATS.beats.slice(0, 4),
      { text: 'Free reading - link in bio.', seconds: 1.6 },
    ]
    useStore([draft('resume', { ig: 3, beats })])
    const r = await renderDailyVisuals(DATE, { deadlineMs: far(), moreRunsToday: true })
    expect(r.kineticReels).toBe(1)
    const prompt = callsOf('safety')[0].userPrompt
    expect(prompt).toContain('Upheaval you can see coming')
    expect(prompt).toContain('Let the revelation land')
    expect(prompt.toLowerCase()).not.toContain('link in bio')
    expect(prompt.toLowerCase()).not.toContain('free reading')
  })

  it('a CTA beat with extra words is still checked', async () => {
    const beats = [
      ...GOOD_BEATS.beats.slice(0, 4),
      { text: 'free reading for your sign, link in bio', seconds: 1.6 },
    ]
    useStore([draft('resume', { ig: 3, beats })])
    await renderDailyVisuals(DATE, { deadlineMs: far(), moreRunsToday: true })
    expect(callsOf('safety')[0].userPrompt).toContain('free reading for your sign, link in bio')
  })
})

describe('safety-cap headroom is checked before a visual call is bought', () => {
  const far = () => Date.now() + 250_000
  const budget = (o: Record<string, unknown>) => ({
    mode: 'full',
    budgetUsd: 200,
    spentUsd: 120,
    byKind: { safety: 2 },
    kindCaps: { safety: 15 },
    ...o,
  })
  beforeEach(() => {
    process.env.SOCIAL_IG_CAROUSELS = '1'
  })

  it('safety cap already spent ⇒ no visual or safety call at all; the reel goes to Ken Burns', async () => {
    h.getBudget.mockResolvedValue(budget({ byKind: { safety: 15 } }))
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far(), moreRunsToday: true })
    expect(h.callJson).not.toHaveBeenCalled()
    expect(r.skipped).toContain('carousel_no_safety:car')
    expect(r.skipped).toContain('reel_no_safety:reel')
    expect(r.carousels).toBe(0)
    expect(r.kenBurnsReels).toBe(1)
  })

  it('less than one safety check left under the cap ⇒ no visual call', async () => {
    h.getBudget.mockResolvedValue(budget({ byKind: { safety: 14.9 } }))
    useStore(todayDrafts())
    await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(callsOf('visual')).toHaveLength(0)
  })

  it('monthly total too close to the budget for a visual call plus its check ⇒ no visual call', async () => {
    h.getBudget.mockResolvedValue(budget({ spentUsd: 199.5 }))
    useStore(todayDrafts())
    await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(callsOf('visual')).toHaveLength(0)
  })

  it('room left ⇒ buys as usual (carousel + reel, each with its check)', async () => {
    h.getBudget.mockResolvedValue(budget({ byKind: { safety: 14 } }))
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(callsOf('visual')).toHaveLength(2)
    expect(callsOf('safety')).toHaveLength(2)
    expect(r.carousels).toBe(1)
    expect(r.kineticReels).toBe(1)
  })

  it('the budget cannot be re-read ⇒ the call itself decides (still buys)', async () => {
    h.getBudget.mockResolvedValueOnce({ mode: 'full' }).mockRejectedValue(new Error('redis'))
    useStore(todayDrafts())
    const r = await renderDailyVisuals(DATE, { deadlineMs: far() })
    expect(callsOf('visual')).toHaveLength(2)
    expect(r.carousels).toBe(1)
  })
})

/* ===================== 그날 종이 리듬 (ink) ===================== */

describe('planDayTones — 예상 발행 순서(릴스 → 캐러셀 → 단일)로 종이를 정한다', () => {
  const tarot = (id: string, o: Parameters<typeof draft>[1] = {}) => draft(id, o)
  const saju = (id: string, o: Parameters<typeof draft>[1] = {}) =>
    draft(id, { category: 'saju', cardName: 'Wood-Rat day', isReversed: false, ...o })

  it('바로 앞 타일과 다르게 — 어제 마지막(밤) 다음 릴스는 밤 X, 캐러셀은 릴스와 다르게, 단일은 캐러셀과 다르게', () => {
    const drafts = [tarot('reel'), saju('car'), tarot('s1'), saju('s2', { category: 'calendar' })]
    const t = planDayTones({
      drafts,
      history: ['night'],
      reelIds: new Set(['reel']),
      carouselIds: new Set(['car']),
    })
    expect(t.get('reel')).not.toBe('night')
    expect(t.get('car')).not.toBe(t.get('reel'))
    // 단일 카드는 모두 같은 앞줄(캐러셀 뒤)에 맞춘다 — 어느 것이 세 번째로 나가도 이웃과 다르다.
    expect(t.get('s1')).not.toBe(t.get('car'))
    expect(t.get('s2')).not.toBe(t.get('car'))
    expect(t.size).toBe(4)
  })

  it('단일 카드는 릴스 종이도 피한다 — 캐러셀이 실패해 단일이 릴스 바로 뒤에 서도 이웃과 다르다', () => {
    const drafts = [
      tarot('reel'),
      saju('car'),
      tarot('s1', { ig: 9 }),
      tarot('s2', { ig: 8 }),
      saju('s3', { category: 'calendar', ig: 7 }),
    ]
    for (const history of [[], ['day'], ['night'], ['wood', 'day']] as SocialCardTone[][]) {
      const t = planDayTones({
        drafts,
        history,
        reelIds: new Set(['reel']),
        carouselIds: new Set(['car']),
      })
      for (const id of ['s1', 's2', 's3']) {
        expect(t.get(id), `${id} vs car`).not.toBe(t.get('car'))
        expect(t.get(id), `${id} vs reel`).not.toBe(t.get('reel'))
      }
      // judge.instagram 순으로 앞 단일과도 다르게 — 캐러셀 없이 단일 두 장이 연달아 나가는 날
      expect(t.get('s2')).not.toBe(t.get('s1'))
      expect(t.get('s3')).not.toBe(t.get('s2'))
    }
  })

  it('캐러셀 대상이 없는 날(lean) — 릴스 → 단일 → 단일이 모두 이웃과 다르다', () => {
    const t = planDayTones({
      drafts: [tarot('reel'), tarot('a', { ig: 9 }), tarot('b', { ig: 8 })],
      history: ['day'],
      reelIds: new Set(['reel']),
      carouselIds: new Set(),
    })
    expect(t.get('reel')).not.toBe('day')
    expect(t.get('a')).not.toBe(t.get('reel'))
    expect(t.get('b')).not.toBe(t.get('a'))
  })

  it('이미 IG 로 나간 초안·제외 초안은 정하지 않는다(그건 history)', () => {
    const t = planDayTones({
      drafts: [tarot('done', { igPublished: true }), tarot('x'), tarot('y')],
      history: [],
      reelIds: new Set(),
      carouselIds: new Set(),
      excludeIds: new Set(['y']),
    })
    expect([...t.keys()]).toEqual(['x'])
  })

  it('공휴일(12/25)엔 밤 종이 없음 — 타로도', () => {
    const t = planDayTones({
      drafts: [tarot('a', { date: '2026-12-25' }), tarot('b', { date: '2026-12-25' })],
      history: ['day'],
      reelIds: new Set(['a']),
      carouselIds: new Set(),
    })
    expect([...t.values()]).not.toContain('night')
    expect(t.get('a')).not.toBe('day')
  })

  it('renderDailyVisuals 가 그날 종이를 초안에 기록한다(바뀐 것만) — 발행 입력이 URL 에 얹는다', async () => {
    process.env.SOCIAL_IG_CAROUSELS = '1'
    useStore(todayDrafts())
    await renderDailyVisuals(DATE, { deadlineMs: Date.now() + 250_000 })
    const toneWrites = h.updateDraft.mock.calls.filter(
      (c: unknown[]) => (c[2] as Partial<SocialPostDraft>).tone !== undefined
    )
    expect(toneWrites.length).toBeGreaterThan(0)
    for (const d of store) expect(d.tone, d.id).toBeDefined()
    // 다시 돌려도 같은 종이면 쓰지 않는다
    h.updateDraft.mockClear()
    await renderDailyVisuals(DATE, { deadlineMs: Date.now() + 250_000 })
    expect(
      h.updateDraft.mock.calls.filter(
        (c: unknown[]) => (c[2] as Partial<SocialPostDraft>).tone !== undefined
      )
    ).toHaveLength(0)
  })
})

// r4 — 실제 파이프라인(renderDailyVisuals → cardLook → socialSlideImageUrl)으로 월요일 12띠 캐러셀을 본다.
// 카드 URL 은 za 이전에 저장된 것(표시 없음)이어도 초안의 series 로 모든 띠 글을 알아본다.
describe('월요일 12띠 한눈에 — 슬라이드 URL 이 상세 장의 세 띠를 지우지 않는다', () => {
  const MONDAY_SLIDES = {
    slides: [
      { kind: 'cover', heading: "This week's best day for every animal", body: 'Find your sign.' },
      {
        kind: 'detail',
        heading: 'Rat, Ox, Tiger',
        body: 'Rat: Thu Dec 24. Ox: Sat Dec 26. Tiger: Tue Dec 22.',
      },
      {
        kind: 'detail',
        heading: 'Rabbit, Dragon, Snake',
        body: 'Rabbit: Wed Dec 23. Dragon: Fri Dec 25. Snake: Sun Dec 27.',
      },
      {
        kind: 'detail',
        heading: 'Horse, Goat, Monkey',
        body: 'Horse: Wed Dec 23. Goat: Thu Dec 24. Monkey: Mon Dec 21.',
      },
      {
        kind: 'detail',
        heading: 'Rooster, Dog, Pig',
        body: 'Rooster: Tue Dec 22. Dog: Sat Dec 26. Pig: Thu Dec 24.',
      },
    ],
  }
  const params = (u: string) => new URLSearchParams(u.split('?')[1])

  beforeEach(() => {
    process.env.SOCIAL_IG_CAROUSELS = '1'
    process.env.SOCIAL_KINETIC_REELS = 'off'
    llmOutputs.carousel = MONDAY_SLIDES
  })

  function zodiacDraft(seriesSlug: string): SocialPostDraft {
    return draft('series', {
      ig: 1,
      category: 'zodiac',
      series: 'week12',
      seriesSlug,
      cardName: "This week's best day for each of the 12 animals (Dec 21-27)",
      cardImage: '/api/social/card?v=zodiac&t=x&h=y&lang=en&a=el%3Aearth',
      isReversed: false,
      subjectDetails: [
        'Rat: Thu Dec 24 (support) · Ox: Sat Dec 26 (ally) · Tiger: Tue Dec 22 (ally)',
        'Rabbit: Wed Dec 23 (ally) · Dragon: Fri Dec 25 (support) · Snake: Sun Dec 27 (ally)',
        'Horse: Wed Dec 23 (ally) · Goat: Thu Dec 24 (ally) · Monkey: Mon Dec 21 (support)',
        'Rooster: Tue Dec 22 (ally) · Dog: Sat Dec 26 (ally) · Pig: Thu Dec 24 (support)',
      ],
    })
  }

  it('week12 · all: 상세 장 4개의 제목·본문 그대로 + za=all', async () => {
    useStore([zodiacDraft('all')])
    const r = await renderDailyVisuals(DATE, { deadlineMs: Date.now() + 250_000 })
    expect(r.skipped).toEqual([])
    expect(r.carousels).toBe(1)
    const saved = store.find((d) => d.id === 'series')!
    const urls = saved.slideImageUrls ?? []
    expect(urls).toHaveLength(6)
    MONDAY_SLIDES.slides.slice(1).forEach((s, i) => {
      const p = params(urls[i + 1])
      expect(p.get('t')).toBe(s.heading)
      expect(p.get('b')).toBe(s.body)
      expect(p.get('za')).toBe('all')
    })
  })

  it('한 띠 글(week12 · tiger)은 여전히 한 마리 — 다른 띠로 시작하는 상세 장 문구는 이미지에서 빠진다', async () => {
    useStore([zodiacDraft('tiger')])
    await renderDailyVisuals(DATE, { deadlineMs: Date.now() + 250_000 })
    const urls = store.find((d) => d.id === 'series')!.slideImageUrls ?? []
    expect(urls.length).toBeGreaterThan(0)
    for (const u of urls) expect(params(u).get('za')).toBeNull()
    expect(params(urls[1]).get('t')).not.toBe('Rat, Ox, Tiger')
  })
})
