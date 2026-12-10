import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createHash } from 'crypto'

/* ---------- mocks: Claude 문(llm), 예산(spend), 학습(learn), 배경(aiImage), Redis ---------- */

type Mode = 'full' | 'lean' | 'off'
const state = {
  mode: 'full' as Mode,
  // kind=draft 호출 → 실패 사유를 돌려줄 슬롯(Topic 기준) / 전역 실패
  failDraftFor: null as null | ((userPrompt: string) => string | null),
  judgeOut: { instagram: { winner: 2, score: 8 }, threads: { winner: 3, score: 7 } } as unknown,
  playbook: '',
  // Date.now() 가짜 시계 — draft 호출마다 전진(마감 테스트용). null 이면 실제 시계.
  clock: null as null | number,
  clockStepMs: 0,
}
const llmCalls: Array<{ kind: string; systemPrompt: string; userPrompt: string }> = []
let inFlight = 0
let maxInFlight = 0

function directionN(userPrompt: string): number {
  if (userPrompt.includes('concrete scene')) return 1
  if (userPrompt.includes('contrast or a question')) return 2
  if (userPrompt.includes('engine detail itself')) return 3
  return 0
}

// 소재 이름을 캡션에 그대로 쓰는 "모범" 후보 — 결정론 검증을 통과한다.
function candidateFor(userPrompt: string) {
  const topic = /Topic of the day: (.*)/.exec(userPrompt)?.[1] ?? 'topic'
  const n = directionN(userPrompt)
  return {
    hook: `Hook number ${n} for today.`,
    instagram: {
      caption: `${topic}.\nA calm line for candidate ${n}.`,
      // 타로 슬롯은 #koreanastrology 대신 #tarot 태그(검증이 카테고리별로 본다).
      hashtags: userPrompt.includes('real tags for this category): #tarot')
        ? ['#tarot', '#dailytarot', '#tarotreading', '#tarotcards']
        : ['#koreanastrology', '#astrology', '#horoscope', '#dailyhoroscope', '#zodiacsigns'],
    },
    threads: {
      caption: `${topic.toLowerCase()}\nthreads take ${n}`,
      hashtags: ['#koreanastrology'],
    },
    youtube: { caption: `Short ${n}`, script: 'hook body cta', hashtags: ['#Shorts'] },
  }
}

vi.mock('@/lib/social/llm', () => ({
  callSocialClaudeJson: vi.fn(
    async (
      req: { kind: string; systemPrompt: string; userPrompt: string },
      parse: (raw: unknown) => unknown
    ) => {
      llmCalls.push(req)
      if (req.kind === 'draft' && state.clock !== null) state.clock += state.clockStepMs
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 1))
      inFlight -= 1
      if (req.kind === 'draft') {
        const fail = state.failDraftFor?.(req.userPrompt) ?? null
        if (fail) return { ok: false, reason: fail, usd: 0, mode: state.mode }
        const data = parse(candidateFor(req.userPrompt))
        return { ok: true, data, usd: 0.04, model: 'claude-opus-5-5', mode: state.mode }
      }
      const data = parse(state.judgeOut)
      if (data === null) return { ok: false, reason: 'invalid_json', usd: 0.03, mode: state.mode }
      return { ok: true, data, usd: 0.05, model: 'claude-opus-5-5', mode: state.mode }
    }
  ),
}))
vi.mock('@/lib/social/spend', () => ({
  getSocialBudget: vi.fn(async () => ({ mode: state.mode })),
  kindAllowedInMode: (mode: Mode, kind: string) =>
    mode === 'full' ? true : mode === 'lean' ? kind === 'draft' || kind === 'reply' : false,
}))
vi.mock('@/lib/social/learn', () => ({
  getPlaybook: vi.fn(async () => (state.playbook ? { bullets: [] } : null)),
  renderPlaybookBlock: vi.fn((pb: unknown) =>
    pb ? `<playbook_data>\n${state.playbook}\n</playbook_data>` : ''
  ),
}))
const ensureDailyBackgrounds = vi.fn(async () => ({}))
vi.mock('@/lib/social/aiImage', () => ({
  ensureDailyBackgrounds: (...a: unknown[]) => ensureDailyBackgrounds(...(a as [])),
}))

const store = new Map<string, unknown>()
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn(async (k: string) => (store.has(k) ? structuredClone(store.get(k)) : null)),
  cacheSet: vi.fn(async (k: string, v: unknown) => {
    store.set(k, structuredClone(v))
    return true
  }),
  cacheDel: vi.fn(async (k: string) => store.delete(k)),
  cacheSetNx: vi.fn(async (k: string, v: string) => {
    if (store.has(k)) return false
    store.set(k, v)
    return true
  }),
  cacheGetManyResult: vi.fn(async (keys: string[]) => ({
    hit: true,
    data: keys.map((k) => (store.has(k) ? structuredClone(store.get(k)) : null)),
  })),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import {
  fillDailyDrafts,
  generateDailyDrafts,
  subjectFor,
  ctaUrlFor,
  formatFor,
} from '@/lib/social/generateDrafts'
import { buildTemplateCopy } from '@/lib/social/draftTemplates'
import { validateCandidate } from '@/lib/social/draftJudge'
import { SOCIAL_CATEGORIES, draftSlotKey, type SocialPostDraft } from '@/lib/social/types'

const DATE = '2026-12-09'
const KEY = `social:drafts:${DATE}`
const far = () => Date.now() + 10 * 60_000
const drafts = () => (store.get(KEY) as SocialPostDraft[] | undefined) ?? []
const byKind = (k: string) => llmCalls.filter((c) => c.kind === k)

let nowSpy: ReturnType<typeof vi.spyOn> | null = null

beforeEach(() => {
  store.clear()
  llmCalls.length = 0
  inFlight = 0
  maxInFlight = 0
  ensureDailyBackgrounds.mockClear()
  Object.assign(state, {
    mode: 'full',
    failDraftFor: null,
    judgeOut: { instagram: { winner: 2, score: 8 }, threads: { winner: 3, score: 7 } },
    playbook: '',
    clock: null,
    clockStepMs: 0,
  })
  delete process.env.SOCIAL_DRAFT_ANGLES
  delete process.env.SOCIAL_DRAFT_CANDIDATES
  delete process.env.SOCIAL_TEMPLATE_FALLBACK
})
afterEach(() => {
  nowSpy?.mockRestore()
  nowSpy = null
})

describe('fillDailyDrafts — full mode (best-of-3 + judge)', () => {
  it('fills 12 slots with 36 candidate calls and 12 judge calls', async () => {
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(byKind('draft')).toHaveLength(36)
    expect(byKind('judge')).toHaveLength(12)
    expect(report).toMatchObject({
      date: DATE,
      created: 12,
      total: 12,
      missingSlots: [],
      mode: 'full',
    })
    expect(report.usd).toBeCloseTo(36 * 0.04 + 12 * 0.05, 9)

    const saved = drafts()
    const keys = saved.map(draftSlotKey).sort()
    expect(keys).toEqual(SOCIAL_CATEGORIES.flatMap((c) => [`${c}:A`, `${c}:B`]).sort())
    for (const d of saved) {
      expect(d.locale).toBe('en')
      expect(d.copySource).toBe('llm')
      expect(d.format).toBe(formatFor(d.category!, d.angle!, DATE))
      expect(d.subjectDetails).toEqual(subjectFor(d.category!, DATE).keywordsEn)
      expect(d.judge).toEqual({ instagram: 8, threads: 7, candidates: 3 })
      // IG(+hook·YouTube) = 후보 2, Threads = 후보 3
      expect(d.hook).toBe('Hook number 2 for today.')
      expect(d.variants.find((v) => v.platform === 'instagram')!.caption).toContain('candidate 2')
      expect(d.variants.find((v) => v.platform === 'youtube')!.caption).toBe('Short 2')
      expect(d.variants.find((v) => v.platform === 'threads')!.caption).toContain('threads take 3')
      expect(d.status).toBe('pending')
    }
    // 타로는 카드 아트, 나머지는 후크가 박힌 브랜디드 카드
    const tarot = saved.find((d) => d.category === 'tarot')!
    expect(tarot.cardImage).toBe(subjectFor('tarot', DATE).image)
    const saju = saved.find((d) => d.category === 'saju')!
    expect(saju.cardImage).toContain('/api/social/card?')
    expect(saju.cardImage).toContain(encodeURIComponent('Hook number 2').replace(/%20/g, '+'))
  })

  it('uses one identical system prompt for every candidate (cache prefix) with the playbook', async () => {
    state.playbook = '- do: open with a scene'
    await fillDailyDrafts(DATE, { deadlineMs: far() })
    const systems = new Set(byKind('draft').map((c) => c.systemPrompt))
    expect(systems.size).toBe(1)
    const [sp] = [...systems]
    expect(sp).toContain('<playbook_data>\n- do: open with a scene\n</playbook_data>')
    // 후보 3개는 서로 다른 방향
    const sajuA = byKind('draft').filter(
      (c) => c.userPrompt.includes('Category: saju') && c.userPrompt.includes('Format: classic')
    )
    expect(sajuA.map((c) => directionN(c.userPrompt)).sort()).toEqual([1, 2, 3])
  })

  it('keeps at most 4 slots (≤ 12 requests) in flight', async () => {
    await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(maxInFlight).toBeLessThanOrEqual(12)
    expect(maxInFlight).toBeGreaterThan(3)
  })

  it('judge failure ⇒ first valid candidate with zero scores', async () => {
    state.judgeOut = { instagram: { winner: 9, score: 8 }, threads: { winner: 1, score: 7 } }
    await fillDailyDrafts(DATE, { deadlineMs: far() })
    for (const d of drafts()) {
      expect(d.hook).toBe('Hook number 1 for today.')
      expect(d.judge).toEqual({ instagram: 0, threads: 0, candidates: 3 })
    }
  })

  it('a slot with no valid candidate stays missing (retried next run)', async () => {
    state.failDraftFor = (u) => (u.includes('Category: zodiac') ? 'invalid_json' : null)
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(report.created).toBe(10)
    expect(report.missingSlots.sort()).toEqual(['zodiac:A', 'zodiac:B'])
  })

  it('SOCIAL_DRAFT_CANDIDATES=1 ⇒ one call per slot, no judge; SOCIAL_DRAFT_ANGLES=1 ⇒ 6 slots', async () => {
    process.env.SOCIAL_DRAFT_CANDIDATES = '1'
    process.env.SOCIAL_DRAFT_ANGLES = '1'
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(byKind('draft')).toHaveLength(6)
    expect(byKind('judge')).toHaveLength(0)
    expect(report.created).toBe(6)
    expect(drafts().every((d) => d.angle === 'A')).toBe(true)
    expect(drafts()[0].judge).toEqual({ instagram: 0, threads: 0, candidates: 1 })
  })

  it('clamps SOCIAL_DRAFT_CANDIDATES into 1..3', async () => {
    process.env.SOCIAL_DRAFT_CANDIDATES = '9'
    process.env.SOCIAL_DRAFT_ANGLES = '1'
    await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(byKind('draft')).toHaveLength(18)
  })
})

describe('fillDailyDrafts — budget modes', () => {
  it('lean ⇒ 1 call per slot and 0 judge calls', async () => {
    state.mode = 'lean'
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(byKind('draft')).toHaveLength(12)
    expect(byKind('judge')).toHaveLength(0)
    expect(report).toMatchObject({ created: 12, mode: 'lean' })
    expect(drafts()[0].judge).toEqual({ instagram: 0, threads: 0, candidates: 1 })
  })

  it('off + template fallback off ⇒ zero calls, nothing saved, no backgrounds', async () => {
    state.mode = 'off'
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(llmCalls).toHaveLength(0)
    expect(ensureDailyBackgrounds).not.toHaveBeenCalled()
    expect(report).toMatchObject({ created: 0, total: 0, mode: 'off', usd: 0 })
    expect(report.missingSlots).toHaveLength(12)
  })

  it('off + SOCIAL_TEMPLATE_FALLBACK=on ⇒ zero calls, deterministic angle-A templates', async () => {
    state.mode = 'off'
    process.env.SOCIAL_TEMPLATE_FALLBACK = 'on'
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(llmCalls).toHaveLength(0)
    expect(report.created).toBe(6)
    expect(report.missingSlots.sort()).toEqual(SOCIAL_CATEGORIES.map((c) => `${c}:B`).sort())
    for (const d of drafts()) {
      expect(d.copySource).toBe('template')
      expect(d.angle).toBe('A')
      expect(d.judge).toBeUndefined()
      const ig = d.variants.find((v) => v.platform === 'instagram')!
      const th = d.variants.find((v) => v.platform === 'threads')!
      expect(ig.caption).toContain('Free reading — link in bio.')
      expect(th.caption).toContain('free reading — link in bio')
      expect(`${ig.caption}\n${th.caption}`).not.toMatch(/https?:\/\/|\.com\b/)
    }
  })

  it('a budget stop mid-run halts further LLM calls (templates fill A slots when on)', async () => {
    process.env.SOCIAL_TEMPLATE_FALLBACK = 'on'
    state.failDraftFor = () => 'budget'
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    // 첫 웨이브(4 슬롯 × 3)만 호출되고 이후 슬롯은 LLM 없이 진행
    expect(byKind('draft').length).toBeLessThanOrEqual(12)
    expect(byKind('judge')).toHaveLength(0)
    expect(drafts().every((d) => d.copySource === 'template')).toBe(true)
    expect(report.created).toBe(6)
  })
})

describe('fillDailyDrafts — idempotency, deadline, force', () => {
  it('fills only missing slots; legacy (angle-less) drafts count as angle A', async () => {
    const legacy = {
      id: 'legacy-saju',
      date: DATE,
      locale: 'en',
      category: 'saju',
      cardName: 'x',
      cardImage: '/x',
      isReversed: false,
      hook: 'legacy',
      variants: [],
      status: 'approved',
      createdAt: '',
      updatedAt: '',
    }
    store.set(KEY, [legacy])
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(byKind('draft')).toHaveLength(33)
    expect(report.created).toBe(11)
    expect(report.total).toBe(12)
    expect(drafts().find((d) => d.id === 'legacy-saju')!.hook).toBe('legacy')

    llmCalls.length = 0
    const again = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(llmCalls).toHaveLength(0)
    expect(again.created).toBe(0)
  })

  it('stops starting new slots 60 s before the deadline', async () => {
    // 가짜 시계 — draft 호출마다 10초 전진(슬롯 1개 = 후보 3 = 30초).
    state.clock = 1_000_000
    state.clockStepMs = 10_000
    nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => state.clock ?? 0)
    const report = await fillDailyDrafts(DATE, { deadlineMs: 1_000_000 + 60_000 + 45_000 })
    // 0초·30초에 시작한 2개 슬롯만 — 60초 시점엔 이미 컷오프(마감 60초 전 = 45초)를 지났다.
    expect(byKind('draft')).toHaveLength(6)
    expect(report.created).toBe(2)
    expect(report.missingSlots).toHaveLength(10)
  })

  it('no slot starts at all when already inside the cutoff', async () => {
    const report = await fillDailyDrafts(DATE, { deadlineMs: Date.now() + 30_000 })
    expect(llmCalls).toHaveLength(0)
    expect(report.created).toBe(0)
  })

  it('force keeps published slots, replaces the rest, and keeps old drafts for failed slots', async () => {
    await fillDailyDrafts(DATE, { deadlineMs: far() })
    const before = drafts()
    const pub = before.find((d) => draftSlotKey(d) === 'saju:A')!
    const marked = before.find((d) => draftSlotKey(d) === 'tarot:B')!
    const failing = before.find((d) => draftSlotKey(d) === 'zodiac:A')!
    store.set(
      KEY,
      before.map((d) =>
        d.id === pub.id
          ? {
              ...d,
              status: 'published',
              variants: d.variants.map((v) =>
                v.platform === 'threads' ? { ...v, externalId: 'th_1' } : v
              ),
            }
          : d
      )
    )
    store.set(`social:published:${marked.id}:instagram`, { externalId: 'ig_1' })
    state.failDraftFor = (u) =>
      u.includes('Category: zodiac') && u.includes('Format: classic') ? 'error' : null

    llmCalls.length = 0
    const report = await fillDailyDrafts(DATE, { deadlineMs: far(), force: true })
    // 발행 슬롯 2개는 재생성 대상이 아니다 → 10 슬롯 × 3 후보
    expect(byKind('draft')).toHaveLength(30)
    expect(report.created).toBe(9)
    const after = drafts()
    expect(after).toHaveLength(12)
    const ids = new Set(after.map((d) => d.id))
    expect(ids.has(pub.id)).toBe(true)
    expect(ids.has(marked.id)).toBe(true)
    expect(ids.has(failing.id)).toBe(true)
    const replaced = before.filter((d) => ![pub.id, marked.id, failing.id].includes(d.id))
    for (const d of replaced) expect(ids.has(d.id)).toBe(false)
  })

  it('generateDailyDrafts returns the drafts after fill', async () => {
    const out = await generateDailyDrafts(DATE)
    expect(out).toHaveLength(12)
    expect(out.map((d) => d.id).sort()).toEqual(
      drafts()
        .map((d) => d.id)
        .sort()
    )
  })
})

describe('subjects are unchanged (pinned snapshot from the pre-change code)', () => {
  // 캘린더 영어 각도 — 질문형(현재) → 예전 문구.
  const OLD_CALENDAR_ANGLE_EN: Record<string, string> = {
    'a day for big decisions?': 'a day for big decisions?',
    'a day to sign?': 'signing & contracts timing',
    'time for the honest talk?': 'timing the honest talk',
    'a day to rest?': 'signals to rest',
    'spend or save today?': 'spend or save today',
    'start something new?': 'starting something new',
    'a day to mend things?': 'mending a relationship',
    'make the bold career move?': 'bold career moves',
    'push or pace yourself?': 'checking your energy rhythm',
    'clear the backlog?': 'clearing the backlog',
    'book the meeting or the date?': 'scheduling meetings & dates',
    'plan the week ahead?': 'planning the week ahead',
  }
  const PINNED: Record<string, { hash: string; names: Record<string, string> }> = {
    '2026-07-20': {
      hash: '2768000ea8705234acd3b43d17a9e7f60e92d939e8089846e81d3c033dc9f6f8',
      names: {
        tarot: 'Nine of Wands (upright)',
        saju: 'Wood-Goat day (乙未)',
        astrology: 'Sign spotlight: Libra',
        compatibility: 'Friends-to-lovers pairings',
        calendar: 'Wood-Goat day: a day to mend things?',
        zodiac: 'Rabbit rising · Ox caution (乙未)',
      },
    },
    '2026-12-09': {
      hash: 'c6f0db003bf54d0cf0585add872481ef90b7692de31a90ce6dc3ce9bc6b2413d',
      names: {
        tarot: 'Six of Pentacles (upright)',
        saju: 'Fire-Snake day (丁巳)',
        astrology: 'Sign spotlight: Leo',
        compatibility: 'Pairings that survive long distance',
        calendar: 'Fire-Snake day: spend or save today?',
        zodiac: 'Ox rising · Pig caution (丁巳)',
      },
    },
    '2027-01-01': {
      hash: '8a52eb83d4ad9ecf90afbe19172f597e63a1de2ed48c1621a6b2804fd98bf3ec',
      names: {
        tarot: 'Queen of Wands (reversed)',
        saju: 'Metal-Dragon day (庚辰)',
        astrology: 'Sign spotlight: Cancer',
        compatibility: 'Love languages, by five elements',
        calendar: 'Metal-Dragon day: a day to rest?',
        zodiac: 'Rat rising · Dog caution (庚辰)',
      },
    },
  }
  for (const [date, pin] of Object.entries(PINNED)) {
    it(date, () => {
      const subs = SOCIAL_CATEGORIES.map((c) => subjectFor(c, date))
      expect(Object.fromEntries(SOCIAL_CATEGORIES.map((c, i) => [c, subs[i].nameEn]))).toEqual(
        pin.names
      )
      // 의도된 유일한 변경: 별자리 소재에서 '출생차트/트랜짓' 키워드 제거(행성 위치는 계산하지
      // 않으므로 디테일로 주지 않는다). 그것만 되돌리면 옛 스냅샷과 바이트 단위로 같아야 한다.
      const astro = subs[SOCIAL_CATEGORIES.indexOf('astrology')]
      expect(astro.keywordsEn).not.toContain('natal chart')
      expect(astro.keywordsEn).not.toContain('transits')
      // 두 번째 의도된 변경(엔진 사실 영어화): 사주·캘린더에 천간·지지 관계 줄, 캘린더 영어
      // 타이밍 판정("Earth day: good for …" ← 예전 "Earth day energy"), 띠운세 tagsEn.
      // 세 번째: 캘린더 영어 각도를 질문형으로(카드 부제가 권유로 읽히지 않게).
      // 이것들도 되돌리면 옛 스냅샷과 같아야 한다(다른 소재 드리프트 없음).
      const undoEngineFacts = (sub: (typeof subs)[number], category: string) => {
        const rest = { ...sub }
        delete rest.tagsEn
        if (category === 'calendar') {
          const [day, angle] = sub.nameEn.split(': ')
          rest.nameEn = `${day}: ${OLD_CALENDAR_ANGLE_EN[angle] ?? angle}`
        }
        const keywordsEn = sub.keywordsEn
          .filter((k) => !k.startsWith('stem-branch relation:'))
          .map((k) =>
            category === 'calendar' ? k.replace(/^(\w+) day: good for .+$/, '$1 day energy') : k
          )
        return { ...rest, keywordsEn }
      }
      const restored = subs.map((raw, i) => {
        const sub = undoEngineFacts(raw, SOCIAL_CATEGORIES[i])
        return SOCIAL_CATEGORIES[i] === 'astrology'
          ? {
              ...sub,
              keywordsKo: [...sub.keywordsKo, '출생차트', '트랜짓'],
              keywordsEn: [...sub.keywordsEn, 'natal chart', 'transits'],
            }
          : sub
      })
      expect(createHash('sha256').update(JSON.stringify(restored)).digest('hex')).toBe(pin.hash)
    })
  }
})

describe('template copy', () => {
  it('passes the same deterministic validator for every category', () => {
    // validateCandidate 는 참여 유도 금지(send this to·save this·tag a…)와 IG 3~5 태그도 본다.
    for (const date of ['2026-07-20', '2026-12-09', '2026-12-10', '2027-01-01']) {
      for (const c of SOCIAL_CATEGORIES) {
        const subject = subjectFor(c, date)
        const copy = buildTemplateCopy(c, subject, ctaUrlFor(c, subject))
        expect(validateCandidate(copy, subject, c)).toEqual({ ok: true, problems: [] })
        expect([...copy.hook].length).toBeLessThanOrEqual(60)
        expect(copy.youtube.script).toContain(ctaUrlFor(c, subject))
      }
    }
  })

  it('IG tags: 3–5, no #koreanastrology on tarot, zodiac carries #yearofthe<animal>', () => {
    for (const date of ['2026-07-20', '2026-12-10']) {
      for (const c of SOCIAL_CATEGORIES) {
        const subject = subjectFor(c, date)
        const tags = buildTemplateCopy(c, subject, ctaUrlFor(c, subject)).instagram.hashtags
        expect(tags.length).toBeGreaterThanOrEqual(3)
        expect(tags.length).toBeLessThanOrEqual(5)
        if (c === 'tarot') expect(tags).not.toContain('#koreanastrology')
        else expect(tags).toContain('#koreanastrology')
      }
    }
    const zodiac = subjectFor('zodiac', '2026-12-10')
    expect(zodiac.tagsEn).toEqual([expect.stringMatching(/^#yearofthe[a-z]+$/)])
    expect(buildTemplateCopy('zodiac', zodiac, 'x').instagram.hashtags).toEqual([
      '#chinesezodiac',
      '#koreanastrology',
      '#saju',
      zodiac.tagsEn![0],
    ])
  })
})
