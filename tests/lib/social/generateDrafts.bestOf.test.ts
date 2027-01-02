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
  // 지출 조절기(getSocialBoost) — 기본 보통(stage 1).
  boost: { boost: false, stage: 1 } as {
    boost: boolean
    stage: 0 | 1 | 2
    kindHeadroom?: Record<'draft' | 'judge' | 'reply', 'ok' | 'tight' | 'low'>
  },
  // 심사 응답을 user 프롬프트로 만드는 함수(v2 셔플 매핑 검증용). null 이면 judgeOut.
  judgeFn: null as null | ((userPrompt: string) => unknown),
  // 안전 검사(kind safety — 심사가 돌지 않은 글) 응답. safetyFail 이면 그 사유로 실패.
  safetyOut: safeVerdict() as unknown,
  safetyFail: null as null | string,
  // 안전 검사 호출마다 (응답 전에) 불린다 — 실행 도중 모드 전환 같은 상황 재현용.
  onSafety: null as null | (() => void),
}
const llmCalls: Array<{ kind: string; systemPrompt: string; userPrompt: string }> = []
/** 안전 검사 통과 응답 (두 플랫폼 ok). */
function safeVerdict() {
  return { instagram: { ok: true, reason: '' }, threads: { ok: true, reason: '' } }
}
let inFlight = 0
let maxInFlight = 0

function directionN(userPrompt: string): number {
  if (userPrompt.includes('never heard of Saju')) return 4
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
      if (req.kind === 'safety') {
        state.onSafety?.()
        if (state.safetyFail)
          return { ok: false, reason: state.safetyFail, usd: 0, mode: state.mode }
        const data = parse(state.safetyOut)
        if (data === null) return { ok: false, reason: 'invalid_json', usd: 0.01, mode: state.mode }
        return { ok: true, data, usd: 0.01, model: 'claude-opus-5-5', mode: state.mode }
      }
      const data = parse(state.judgeFn ? state.judgeFn(req.userPrompt) : state.judgeOut)
      if (data === null) return { ok: false, reason: 'invalid_json', usd: 0.03, mode: state.mode }
      return { ok: true, data, usd: 0.05, model: 'claude-opus-5-5', mode: state.mode }
    }
  ),
}))
vi.mock('@/lib/social/spend', () => ({
  getSocialBudget: vi.fn(async () => ({ mode: state.mode })),
  getSocialBoost: vi.fn(async () => ({ ...state.boost, reason: 'test' })),
  kindAllowedInMode: (mode: Mode, kind: string) =>
    mode === 'full'
      ? true
      : mode === 'lean'
        ? kind === 'draft' || kind === 'safety' || kind === 'reply'
        : false,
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
import { holidayJudgeLineEn } from '@/lib/social/holidays'
import { SOCIAL_CATEGORIES, draftSlotKey, type SocialPostDraft } from '@/lib/social/types'
import { CALENDAR_ANGLES } from '@/lib/social/topicPlan'
import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import { bioBriefLineEn } from '@/lib/social/bioTarget'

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
    boost: { boost: false, stage: 1 },
    judgeFn: null,
    safetyOut: safeVerdict(),
    safetyFail: null,
    onSafety: null,
  })
  // 기존 테스트는 v1 심사(원래 번호·순서)를 핀한다. v2(기본)는 아래 spend-up 블록에서.
  process.env.SOCIAL_JUDGE_V2 = 'off'
  delete process.env.SOCIAL_SERIES
  delete process.env.SOCIAL_DEEP_CANDIDATE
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
      // 플랫폼별로 나갈 수 있는 초안 수 — 초안 크론의 platform_starved 경보가 읽는다.
      platformDrafts: { instagram: 12, threads: 12 },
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
      expect(d.judge).toEqual({
        instagram: 8,
        threads: 7,
        candidates: 3,
        winnerDirection: { instagram: 2, threads: 3 },
      })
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

  it('judge failure ⇒ first valid candidate with zero scores, after one safety check per slot', async () => {
    state.judgeOut = { instagram: { winner: 9, score: 8 }, threads: { winner: 1, score: 7 } }
    await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(byKind('judge')).toHaveLength(12)
    expect(byKind('safety')).toHaveLength(12)
    expect(drafts()).toHaveLength(12)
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

  it('SOCIAL_DRAFT_CANDIDATES is a ceiling in 1..4 (9 ⇒ 4; 3 without boost)', async () => {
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
    // 심사가 없으니 슬롯마다 안전 검사 1회 (lean 에서도 허용되는 kind).
    expect(byKind('safety')).toHaveLength(12)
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

describe('fillDailyDrafts — judge veto and the safety check', () => {
  const zero = { stop: 0, plain: 0, send: 0, save: 0, reply: 0, detail: 0, tone: 0, zero: 'bait' }
  const ok = { stop: 2, plain: 1, send: 1, save: 1, reply: 1, detail: 1, tone: 1, zero: '' }
  const nsOf = (u: string) => [...u.matchAll(/<candidate n="(\d+)">/g)].map((m) => Number(m[1]))

  it('judge zeroes every candidate on Threads ⇒ IG-only drafts (no Threads variant, reason code kept)', async () => {
    process.env.SOCIAL_JUDGE_V2 = 'on'
    state.judgeFn = (u) => ({
      candidates: nsOf(u).map((n) => ({ n, instagram: ok, threads: zero })),
    })
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(report.created).toBe(12)
    expect(report.vetoedSlots).toBe(12)
    // Threads 는 나갈 초안 0 — 마지막 초안 크론이 platform_starved:threads 경보를 낸다.
    expect(report.platformDrafts).toEqual({ instagram: 12, threads: 0 })
    expect(byKind('safety')).toHaveLength(0)
    for (const d of drafts()) {
      expect(d.variants.map((v) => v.platform)).toEqual(['instagram', 'youtube'])
      expect(d.vetoed).toEqual({ threads: 'judge_veto' })
      expect(d.judge?.threads).toBe(0)
      // 보류 사유는 코드뿐 — 글 본문이 들어가지 않는다.
      expect(JSON.stringify(d.vetoed)).not.toMatch(/Hook|threads take/)
    }
  })

  it('judge zeroes every candidate on both platforms ⇒ no draft; the slot stays missing for the next run', async () => {
    process.env.SOCIAL_JUDGE_V2 = 'on'
    process.env.SOCIAL_TEMPLATE_FALLBACK = 'on'
    state.judgeFn = (u) => ({
      candidates: nsOf(u).map((n) => ({ n, instagram: zero, threads: zero })),
      instagram: { winner: 1 },
      threads: { winner: 1 },
    })
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(report.created).toBe(0)
    expect(report.missingSlots).toHaveLength(12)
    expect(report.vetoedSlots).toBe(12)
    // 심사가 막은 글은 템플릿으로 바꾸지 않는다 (LLM 이 멈춘 게 아니다).
    expect(drafts()).toHaveLength(0)
  })

  it('lean: the safety check vetoes Threads ⇒ IG-only drafts', async () => {
    state.mode = 'lean'
    state.safetyOut = {
      instagram: { ok: true, reason: '' },
      threads: { ok: false, reason: 'engagement bait' },
    }
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(byKind('safety')).toHaveLength(12)
    expect(report.created).toBe(12)
    for (const d of drafts()) {
      expect(d.variants.some((v) => v.platform === 'threads')).toBe(false)
      expect(d.vetoed).toEqual({ threads: 'safety_veto' })
    }
  })

  it('lean: a failing safety call (error) fails closed — no drafts, no templates, retried next run', async () => {
    state.mode = 'lean'
    process.env.SOCIAL_TEMPLATE_FALLBACK = 'on'
    state.safetyFail = 'error'
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(byKind('draft')).toHaveLength(12)
    expect(byKind('safety')).toHaveLength(12)
    expect(report.created).toBe(0)
    expect(report.missingSlots).toHaveLength(12)
    expect(drafts()).toHaveLength(0)
  })

  it.each(['disabled', 'unavailable'])(
    'lean: a safety call stopped (%s) also stops buying candidates for the rest of the run',
    async (reason) => {
      state.mode = 'lean'
      state.safetyFail = reason
      const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
      expect(report.created).toBe(0)
      expect(byKind('draft').length).toBeLessThanOrEqual(4)
      expect(byKind('draft').length).toBeLessThan(12)
    }
  )

  it('lean: a safety call blocked by the budget fails closed, and angle-A slots fall back to templates when on', async () => {
    state.mode = 'lean'
    process.env.SOCIAL_TEMPLATE_FALLBACK = 'on'
    state.safetyFail = 'budget'
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(report.created).toBe(6)
    expect(drafts().every((d) => d.copySource === 'template' && d.angle === 'A')).toBe(true)
    // 검사가 막힌 뒤로는 후보를 더 사지 않는다 — 이미 돌던 슬롯(동시 최대 4)만 샀다.
    expect(byKind('draft').length).toBeLessThanOrEqual(4)
    expect(byKind('safety').length).toBeLessThanOrEqual(4)

    // 템플릿 폴백이 꺼져 있으면 아무것도 저장하지 않는다(크론이 0건 경보를 낸다).
    store.clear()
    delete process.env.SOCIAL_TEMPLATE_FALLBACK
    const off = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(off.created).toBe(0)
  })
})

describe('fillDailyDrafts — safety check blocked in full mode (judged slots go on)', () => {
  // 2026-12-17 검증 S1/S2: full 모드에서 안전 검사 상한이 찼을 때 — 심사가 도는 슬롯은 검사가
  // 필요 없으니 계속 채우고, 심사 없이 뽑힐 슬롯만 비운다(예전엔 한 슬롯의 거절이 실행 전체를 멈춰
  // 12 중 2 만 채웠다).
  const topicOf = (userPrompt: string) => /Topic of the day: (.*)/.exec(userPrompt)?.[1] ?? ''
  /** 처음 도착한 프롬프트의 소재 슬롯만 후보 2·3 이 실패 → 유효 1개 → 심사 없이 안전 검사로. */
  const singleValidForFirstTopic = () => {
    let first: string | null = null
    state.failDraftFor = (userPrompt) => {
      const t = topicOf(userPrompt)
      if (first === null) first = t
      return t === first && directionN(userPrompt) !== 1 ? 'error' : null
    }
    return () => first
  }

  it('S1: safety cap reached, every slot judged ⇒ 12/12 and no safety call', async () => {
    state.safetyFail = 'budget'
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(report.created).toBe(12)
    expect(report.missingSlots).toEqual([])
    expect(byKind('draft')).toHaveLength(36)
    expect(byKind('judge')).toHaveLength(12)
    expect(byKind('safety')).toHaveLength(0)
  })

  it('S2: one unjudged slot hits the blocked safety check ⇒ only that topic is lost; judged slots still fill', async () => {
    state.safetyFail = 'budget'
    const firstTopic = singleValidForFirstTopic()
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    const t = firstTopic()!
    const lostSlots = byKind('draft').filter((c) => topicOf(c.userPrompt) === t).length / 3
    expect(lostSlots).toBeGreaterThanOrEqual(1)
    expect(lostSlots).toBeLessThan(4)
    // 모든 슬롯이 후보를 샀다 — 한 슬롯의 거절이 실행을 멈추지 않는다.
    expect(byKind('draft')).toHaveLength(36)
    expect(byKind('judge')).toHaveLength(12 - lostSlots)
    expect(byKind('safety').length).toBeGreaterThanOrEqual(1)
    expect(byKind('safety').length).toBeLessThanOrEqual(lostSlots)
    expect(report.created).toBe(12 - lostSlots)
    expect(report.missingSlots).toHaveLength(lostSlots)
    expect(drafts().every((d) => d.copySource !== 'template')).toBe(true)
  })

  it('S2 with templates on: the lost angle-A slot falls back to a template; B slots stay empty', async () => {
    process.env.SOCIAL_TEMPLATE_FALLBACK = 'on'
    state.safetyFail = 'budget'
    const firstTopic = singleValidForFirstTopic()
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    const t = firstTopic()!
    const lostSlots = byKind('draft').filter((c) => topicOf(c.userPrompt) === t).length / 3
    const templates = drafts().filter((d) => d.copySource === 'template')
    expect(templates.every((d) => d.angle === 'A')).toBe(true)
    expect(templates.length).toBeLessThanOrEqual(lostSlots)
    // 심사가 돈 슬롯은 템플릿이 아니라 모델 글 그대로.
    expect(drafts().filter((d) => d.copySource !== 'template')).toHaveLength(12 - lostSlots)
    expect(report.created).toBe(12 - report.missingSlots.length)
    expect(report.missingSlots.every((k) => k.endsWith(':B'))).toBe(true)
  })

  it('after the block, a slot that would go unjudged (the run turned lean) buys no candidates', async () => {
    state.safetyFail = 'budget'
    singleValidForFirstTopic()
    // 첫 안전 검사 뒤 이 달이 lean 으로 넘어간다 — 그 뒤 시작하는 슬롯은 후보 1 · 심사 없음.
    state.onSafety = () => {
      state.mode = 'lean'
    }
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    // 이미 돌던 슬롯(동시 최대 4)만 후보를 샀다. 나머지는 검사를 못 지날 글이라 사지 않는다.
    expect(byKind('draft').length).toBeLessThanOrEqual(4 * 3)
    expect(byKind('draft').every((c) => !c.userPrompt.includes('never heard of Saju'))).toBe(true)
    expect(byKind('safety').length).toBeLessThanOrEqual(4)
    expect(report.created).toBeLessThanOrEqual(4)
    expect(report.created).toBe(byKind('judge').length)
  })

  it('kind headroom low (no judge in full mode) ⇒ a blocked safety check still stops the run', async () => {
    state.boost = {
      boost: false,
      stage: 1,
      kindHeadroom: { draft: 'ok', judge: 'low', reply: 'ok' },
    }
    state.safetyFail = 'budget'
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(report.created).toBe(0)
    expect(byKind('judge')).toHaveLength(0)
    expect(byKind('draft').length).toBeLessThanOrEqual(4)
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
  // 띠운세 영어 본문 — 쉬운 말(현재, 사이트 점검 FX-09) → 예전 용어 문장. 각 관계의 첫 번째 문구만 바뀌었다.
  const OLD_ZODIAC_COPY_EN: Array<[string, string]> = [
    [
      'Today’s energy clashes head-on with your sign.',
      'Today’s day-energy clashes head-on with your sign (chung).',
    ],
    ['A day of friction with rules and red tape.', 'A day of xing (friction with rules).'],
    ['A day of quiet undermining.', 'A day of hai (quiet undermining).'],
    [
      'A day when plans break easily. Schedules crack —',
      'A day of pa (breakage). Schedules crack easily —',
    ],
    [
      'Today’s energy is in natural harmony with your sign.',
      'Today’s energy forms a six-harmony (yukhap) with your sign.',
    ],
    [
      'Your sign and today’s energy pull in the same direction.',
      'Your sign locks into a three-harmony (samhap) with today’s energy.',
    ],
    ['Today is your own animal’s day —', 'Today’s branch doubles your own (bogeum) —'],
    ['Today’s element matches your sign’s —', 'Today’s element stands level with yours (bihwa) —'],
  ]
  const oldZodiacCopy = (k: string) =>
    OLD_ZODIAC_COPY_EN.reduce((acc, [now, before]) => acc.replace(now, before), k)
  // holidayHash — 미국 공휴일 날짜만: 타로(무거운 카드 다시 뽑기)·띠운세(조심할 띠 없음)는
  // 공휴일에 의도적으로 바뀌므로(네 번째 의도된 변경, holidaySubjects.test) 나머지 4 카테고리만
  // 옛 코드에서 잰 해시와 비교한다.
  const PINNED: Record<
    string,
    { hash: string; holidayHash?: string; names: Record<string, string> }
  > = {
    '2026-07-20': {
      hash: '2768000ea8705234acd3b43d17a9e7f60e92d939e8089846e81d3c033dc9f6f8',
      names: {
        tarot: 'Nine of Wands (upright)',
        saju: 'Wood-Goat day (乙未)',
        astrology: 'Sign spotlight: Libra',
        compatibility: 'Friends-to-lovers pairings',
        // 옛 순환: 'a day to mend things?' (여덟 번째 의도된 변경 — 아래 undoAngleRotation)
        calendar: 'Wood-Goat day: push or pace yourself?',
        zodiac: 'Rabbit rising · Ox caution (Wood day)',
      },
    },
    '2026-12-09': {
      hash: 'c6f0db003bf54d0cf0585add872481ef90b7692de31a90ce6dc3ce9bc6b2413d',
      names: {
        tarot: 'Six of Pentacles (upright)',
        saju: 'Fire-Snake day (丁巳)',
        astrology: 'Sign spotlight: Leo',
        compatibility: 'Pairings that survive long distance',
        // 옛 순환: 'spend or save today?' — 은퇴한 돈 각도(k4)
        calendar: 'Fire-Snake day: a day to rest?',
        zodiac: 'Ox rising · Pig caution (Fire day)',
      },
    },
    // New Year's Day — 예전 Queen of Wands 역방향(Jealousy) · 'Rat rising · Dog caution (庚辰)'.
    '2027-01-01': {
      hash: '8a52eb83d4ad9ecf90afbe19172f597e63a1de2ed48c1621a6b2804fd98bf3ec',
      holidayHash: '056ba1349f3328ca1e3407035363648c56a5133308dd7b5faff9c7e44c9fa206',
      names: {
        tarot: 'Knight of Wands (upright)',
        saju: 'Metal-Dragon day (庚辰)',
        astrology: 'Sign spotlight: Cancer',
        compatibility: 'Love languages, by five elements',
        // 옛 순환: 'a day to rest?'
        calendar: 'Metal-Dragon day: clear the backlog?',
        zodiac: 'Rat rising (Metal day)',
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
      // 다섯 번째(2026-12-16 검증 리뷰): 띠운세 날 이름을 한자 일진 대신 오행으로만
      // ('(乙未)' → '(Wood day)', 'Day pillar 乙未' → 'Today is a Wood day in Korean astrology').
      // 여섯 번째(검증 리뷰 3): 공휴일의 금(金)일 캘린더 타이밍에서 "끊어내기(cutting ties)"를 뺀다.
      // 일곱 번째(사이트 점검 FX-09): 띠운세 영어 본문에서 로마자 용어((yukhap)·(hai) 등)를 뺀
      // 쉬운 말 — 운세 페이지와 같은 문장이 소재 키워드로 간다(OLD_ZODIAC_COPY_EN 으로 되돌린다).
      // 여덟 번째(소셜 S1): 돈·계약 캘린더 각도(k1 "a day to sign?" · k4 "spend or save today?")를
      // 은퇴시키고 기본 순환을 은퇴하지 않은 10개 각도의 (JDN + ⌊JDN/10⌋) % 10 으로 — 각도만 바뀐다.
      // 옛 순환 각도(JDN % 12)로 이름(en·ko)을 되돌린다.
      // 이것들도 되돌리면 옛 스냅샷과 같아야 한다(다른 소재 드리프트 없음).
      const [py, pm, pd] = date.split('-').map(Number)
      const oldAngle = CALENDAR_ANGLES[computeDayPillarIndices(py, pm, pd).jdn % 12]
      const undoAngleRotation = (sub: (typeof subs)[number]) => {
        const now = CALENDAR_ANGLES.find((a) => sub.nameEn.endsWith(`: ${a.en}`))!
        return {
          ...sub,
          nameEn: sub.nameEn.replace(`: ${now.en}`, `: ${oldAngle.en}`),
          nameKo: sub.nameKo.replace(`은 ${now.ko}?`, `은 ${oldAngle.ko}?`),
        }
      }
      const hanja = /\(([^)]+)\)$/.exec(subs[SOCIAL_CATEGORIES.indexOf('saju')].nameEn)![1]
      const undoEngineFacts = (sub: (typeof subs)[number], category: string) => {
        const rest = { ...sub }
        delete rest.tagsEn
        if (category === 'zodiac') {
          rest.nameEn = sub.nameEn.replace(/\((?:Wood|Fire|Earth|Metal|Water) day\)$/, `(${hanja})`)
          return {
            ...rest,
            keywordsEn: sub.keywordsEn.map((k) =>
              /^Today is an? \w+ day in Korean astrology$/.test(k)
                ? `Day pillar ${hanja}`
                : oldZodiacCopy(k)
            ),
          }
        }
        if (category === 'calendar') {
          const [day, angle] = sub.nameEn.split(': ')
          rest.nameEn = `${day}: ${OLD_CALENDAR_ANGLE_EN[angle] ?? angle}`
          rest.keywordsKo = sub.keywordsKo.map((k) =>
            k.replace('결단·마무리에 유리한', '결단·마무리·끊어내기에 유리한')
          )
        }
        const keywordsEn = sub.keywordsEn
          .filter((k) => !k.startsWith('stem-branch relation:'))
          .map((k) =>
            category === 'calendar' ? k.replace(/^(\w+) day: good for .+$/, '$1 day energy') : k
          )
        return { ...rest, keywordsEn }
      }
      const restored = subs.map((raw, i) => {
        const sub = undoEngineFacts(
          SOCIAL_CATEGORIES[i] === 'calendar' ? undoAngleRotation(raw) : raw,
          SOCIAL_CATEGORIES[i]
        )
        return SOCIAL_CATEGORIES[i] === 'astrology'
          ? {
              ...sub,
              keywordsKo: [...sub.keywordsKo, '출생차트', '트랜짓'],
              keywordsEn: [...sub.keywordsEn, 'natal chart', 'transits'],
            }
          : sub
      })
      if (pin.holidayHash) {
        const kept = restored.filter((_, i) => !['tarot', 'zodiac'].includes(SOCIAL_CATEGORIES[i]))
        expect(createHash('sha256').update(JSON.stringify(kept)).digest('hex')).toBe(
          pin.holidayHash
        )
        return
      }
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

  it('zodiac hook (printed on the card, reel cover and story) names one animal — no "· X caution"', () => {
    const s = subjectFor('zodiac', '2026-12-17')
    expect(s.nameEn).toMatch(/caution/i) // 엔진 소재명에는 주의 띠가 있다
    expect(buildTemplateCopy('zodiac', s, 'x').hook).toBe('Snake rising (Wood day)')
    for (let i = 0; i < 40; i++) {
      const date = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10)
      const hook = buildTemplateCopy('zodiac', subjectFor('zodiac', date), 'x').hook
      expect(hook, date).not.toMatch(/caution/i)
      expect(hook, date).toMatch(/^[A-Z][a-z]+ rising\b/)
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

/* ---------- 지출 확대(2026-12): 부스트 · 심사 v2 · 시리즈 슬롯 · stage 2 · 미루기 ---------- */

// v2 심사 응답 — <candidate n="k"> 블록 중 원하는 후크(Hook number X)에 만점, 나머지는 낮게.
function v2JudgeFor(igHook: number, thHook: number) {
  return (userPrompt: string) => {
    const blocks = [...userPrompt.matchAll(/<candidate n="(\d+)">(.*?)<\/candidate>/g)]
    const low = { stop: 0, plain: 1, send: 0, save: 0, reply: 0, detail: 1, tone: 1, zero: '' }
    const top = { stop: 2, plain: 2, send: 2, save: 1, reply: 1, detail: 1, tone: 1, zero: '' }
    return {
      candidates: blocks.map(([, n, json]) => ({
        n: Number(n),
        instagram: json.includes(`Hook number ${igHook} `) ? top : low,
        threads: json.includes(`Hook number ${thHook} `) ? top : low,
      })),
      instagram: { winner: 1 },
      threads: { winner: 1 },
      rationale: 'test',
    }
  }
}

describe('spend-up — boost governor, judge v2, series slot', () => {
  beforeEach(() => {
    delete process.env.SOCIAL_JUDGE_V2 // v2 = 기본
  })

  it('boost day: 4 candidates per slot (4th = deep, tier boost), judge at the boost tier, winner direction recorded', async () => {
    state.boost = { boost: true, stage: 0 }
    state.judgeFn = v2JudgeFor(4, 2)
    const report = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(report).toMatchObject({ created: 12, boost: true, stage: 0 })
    const draftCalls = byKind('draft') as Array<{ userPrompt: string; tier?: string }>
    expect(draftCalls).toHaveLength(48)
    const deep = draftCalls.filter((c) => c.tier === 'boost')
    expect(deep).toHaveLength(12)
    expect(deep.every((c) => directionN(c.userPrompt) === 4)).toBe(true)
    expect(draftCalls.filter((c) => !c.tier).every((c) => directionN(c.userPrompt) !== 4)).toBe(
      true
    )
    const judges = byKind('judge') as Array<{ systemPrompt: string; tier?: string }>
    expect(judges).toHaveLength(12)
    expect(judges.every((j) => j.tier === 'boost')).toBe(true)
    expect(judges[0].systemPrompt).toContain('Score EVERY candidate')
    expect(maxInFlight).toBeLessThanOrEqual(16)
    for (const d of drafts()) {
      expect(d.hook).toBe('Hook number 4 for today.')
      expect(d.variants.find((v) => v.platform === 'threads')!.caption).toContain('threads take 2')
      expect(d.judge?.winnerDirection).toEqual({ instagram: 4, threads: 2 })
      expect(d.judge?.criteria?.instagram).toEqual({
        stop: 2,
        plain: 2,
        send: 2,
        save: 1,
        reply: 1,
        detail: 1,
        tone: 1,
      })
      expect(d.judge?.candidates).toBe(4)
      expect(d.judge?.instagram).toBe(10)
    }
  })

  it('v2 shuffles the candidate order per slot (seeded) and maps winners back to the right copy', async () => {
    state.judgeFn = v2JudgeFor(2, 3)
    await fillDailyDrafts(DATE, { deadlineMs: far() })
    const firstShown = byKind('judge').map(
      (j) =>
        /<candidate n="1">(.*?)<\/candidate>/.exec(j.userPrompt)![1].match(/Hook number (\d)/)![1]
    )
    // 적어도 한 슬롯은 원래 순서(1 이 먼저)가 아니다 — 위치 편향 제거.
    expect(firstShown.some((n) => n !== '1')).toBe(true)
    for (const d of drafts()) {
      expect(d.hook).toBe('Hook number 2 for today.')
      expect(d.variants.find((v) => v.platform === 'threads')!.caption).toContain('threads take 3')
      expect(d.judge?.winnerDirection).toEqual({ instagram: 2, threads: 3 })
    }
    // 같은 날·슬롯 ⇒ 같은 순서 (결정론).
    const order1 = byKind('judge').map((j) => j.userPrompt)
    store.clear()
    llmCalls.length = 0
    await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(new Set(byKind('judge').map((j) => j.userPrompt))).toEqual(new Set(order1))
  })

  it('the v2 judge sees <recent> lines of our own published posts from the last 7 days', async () => {
    state.judgeFn = v2JudgeFor(1, 1)
    const prev: SocialPostDraft = {
      id: 'old1',
      date: '2026-12-08',
      locale: 'en',
      category: 'tarot',
      cardName: 'The Star',
      cardImage: '/x.png',
      isReversed: false,
      hook: 'Old hook from yesterday',
      variants: [
        {
          platform: 'threads',
          caption: 'yesterday line one\nsecond',
          hashtags: [],
          externalId: 'T1',
          publishedAt: '2026-12-08T12:05:00Z',
        },
        { platform: 'instagram', caption: 'not published', hashtags: [] },
      ],
      status: 'published',
      createdAt: '',
      updatedAt: '',
    }
    store.set('social:drafts:2026-12-08', [prev])
    await fillDailyDrafts(DATE, { deadlineMs: far() })
    const u = byKind('judge')[0].userPrompt
    expect(u).toContain(
      '<recent platform="threads">\n- Old hook from yesterday / yesterday line one\n</recent>'
    )
    expect(u).not.toContain('not published')
  })

  it('series window: 13 slots, the series draft carries series + animal slug and its own key', async () => {
    const day = '2026-12-26'
    const report = await fillDailyDrafts(day, { deadlineMs: far() })
    expect(report.created).toBe(13)
    const saved = (store.get(`social:drafts:${day}`) as SocialPostDraft[]) ?? []
    const series = saved.filter((d) => d.series)
    expect(series).toHaveLength(1)
    expect(series[0]).toMatchObject({ series: 'y2027', seriesSlug: 'rat', category: 'zodiac' })
    expect(draftSlotKey(series[0])).toBe('zodiac:A:s-y2027')
    expect(series[0].cardName).toBe('2027 Fire Goat year for Rat-year people')
    const seriesCalls = byKind('draft').filter((c) =>
      c.userPrompt.includes('Content angle: Series')
    )
    expect(seriesCalls).toHaveLength(3)
    // 성장 계획 #2 — y2027 시리즈 CTA 는 무료 2027 미리보기.
    expect(seriesCalls[0].userPrompt).toContain('/2027 (free, no sign-up)')
    // SOCIAL_SERIES=off ⇒ 12 슬롯.
    store.clear()
    process.env.SOCIAL_SERIES = 'off'
    const off = await fillDailyDrafts(day, { deadlineMs: far() })
    expect(off.created).toBe(12)
  })

  it('every brief says what the profile link opens on its day, on both ends of the 2027 weeks', async () => {
    for (const day of ['2026-12-25', '2026-12-26', '2027-02-06', '2027-02-07']) {
      llmCalls.length = 0
      await fillDailyDrafts(day, { deadlineMs: far() })
      const briefs = byKind('draft').map((c) => c.userPrompt.split('\n'))
      expect(briefs.length, day).toBeGreaterThanOrEqual(36)
      for (const brief of briefs) expect(brief, day).toContain(bioBriefLineEn(day))
    }
  })

  it('stage 2: regular slots drop to 2 candidates; the series slot keeps 3; the judge still runs', async () => {
    state.boost = { boost: false, stage: 2 }
    state.judgeFn = v2JudgeFor(1, 2)
    const report = await fillDailyDrafts('2026-12-26', { deadlineMs: far() })
    expect(report).toMatchObject({ created: 13, boost: false, stage: 2 })
    expect(byKind('draft')).toHaveLength(12 * 2 + 3)
    expect(byKind('judge')).toHaveLength(13)
  })

  it('boost but the window is short: defer to the next run (allowDefer) or fall back to standard slots', async () => {
    state.boost = { boost: true, stage: 0 }
    state.judgeFn = v2JudgeFor(1, 1)
    const now = Date.now()
    const deferred = await fillDailyDrafts(DATE, {
      deadlineMs: now + 200_000,
      callDeadlineMs: now + 120_000,
      allowDefer: true,
    })
    expect(deferred.deferred).toBe(12)
    expect(deferred.created).toBe(0)
    expect(llmCalls).toHaveLength(0)

    const fallback = await fillDailyDrafts(DATE, {
      deadlineMs: now + 200_000,
      callDeadlineMs: now + 120_000,
    })
    expect(fallback.created).toBe(12)
    expect(byKind('draft')).toHaveLength(36)
    expect((byKind('draft') as Array<{ tier?: string }>).some((c) => c.tier)).toBe(false)
    expect((byKind('judge') as Array<{ tier?: string }>).some((c) => c.tier)).toBe(false)
  })

  it('SOCIAL_DEEP_CANDIDATE=off on a boost day ⇒ 3 candidates, the judge keeps the boost tier', async () => {
    state.boost = { boost: true, stage: 0 }
    state.judgeFn = v2JudgeFor(1, 1)
    process.env.SOCIAL_DEEP_CANDIDATE = 'off'
    await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(byKind('draft')).toHaveLength(36)
    expect((byKind('draft') as Array<{ tier?: string }>).some((c) => c.tier)).toBe(false)
    expect((byKind('judge') as Array<{ tier?: string }>).every((c) => c.tier === 'boost')).toBe(
      true
    )
  })

  it('lean in the series window: the series slot is dropped (12 slots, 1 call each), never paid for', async () => {
    state.mode = 'lean'
    const report = await fillDailyDrafts('2026-12-26', { deadlineMs: far() })
    expect(report).toMatchObject({ created: 12, mode: 'lean' })
    expect(report.missingSlots).toEqual([])
    expect(byKind('draft')).toHaveLength(12)
    expect(byKind('draft').some((c) => c.userPrompt.includes('Content angle: Series'))).toBe(false)
    const saved = (store.get('social:drafts:2026-12-26') as SocialPostDraft[]) ?? []
    expect(saved.some((d) => d.series)).toBe(false)
  })

  it('the month flips to lean mid-run: later slots drop to 1 candidate with no judge, the series slot is skipped', async () => {
    state.boost = { boost: true, stage: 0 }
    state.judgeFn = v2JudgeFor(1, 1)
    const { getSocialBudget } = await import('@/lib/social/spend')
    let reads = 0
    vi.mocked(getSocialBudget).mockImplementation(async () => {
      reads += 1
      // 첫 읽기(실행 시작) = full, 그 뒤 슬롯마다 다시 읽으면 lean.
      return { mode: reads === 1 ? 'full' : 'lean' } as Awaited<ReturnType<typeof getSocialBudget>>
    })
    try {
      const report = await fillDailyDrafts('2026-12-26', { deadlineMs: far() })
      expect(report.created).toBe(12)
      expect(byKind('draft')).toHaveLength(12)
      expect(byKind('judge')).toHaveLength(0)
      expect((byKind('draft') as Array<{ tier?: string }>).some((c) => c.tier)).toBe(false)
      expect(byKind('draft').some((c) => c.userPrompt.includes('Content angle: Series'))).toBe(
        false
      )
      expect(reads).toBeGreaterThan(1)
    } finally {
      vi.mocked(getSocialBudget).mockImplementation(async () => ({ mode: state.mode }) as never)
    }
  })

  it('draft or judge above its cap pace (tight): regular slots 2 candidates like stage 2, the series slot keeps 3', async () => {
    state.boost = {
      boost: false,
      stage: 1,
      kindHeadroom: { draft: 'tight', judge: 'ok', reply: 'ok' },
    }
    state.judgeFn = v2JudgeFor(1, 2)
    const report = await fillDailyDrafts('2026-12-26', { deadlineMs: far() })
    expect(report.created).toBe(13)
    expect(byKind('draft')).toHaveLength(12 * 2 + 3)
    expect(byKind('judge')).toHaveLength(13)
  })

  it('draft or judge cap nearly used (kind headroom low): 1 candidate per slot, no judge, posting keeps going', async () => {
    state.boost = {
      boost: false,
      stage: 1,
      kindHeadroom: { draft: 'low', judge: 'ok', reply: 'ok' },
    }
    const report = await fillDailyDrafts('2026-12-26', { deadlineMs: far() })
    expect(report.created).toBe(13)
    expect(byKind('draft')).toHaveLength(13)
    expect(byKind('judge')).toHaveLength(0)
    store.clear()
    llmCalls.length = 0
    state.boost = {
      boost: false,
      stage: 1,
      kindHeadroom: { draft: 'ok', judge: 'low', reply: 'ok' },
    }
    const judgeLow = await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(judgeLow.created).toBe(12)
    expect(byKind('draft')).toHaveLength(12)
    expect(byKind('judge')).toHaveLength(0)
  })

  it('US holiday: every judge call carries the date note; the zodiac card names no caution animal', async () => {
    state.judgeFn = v2JudgeFor(1, 1)
    const day = '2026-12-25'
    const note = holidayJudgeLineEn(day)!
    expect(note).toContain('Christmas Day')
    await fillDailyDrafts(day, { deadlineMs: far() })
    const judges = byKind('judge')
    expect(judges.length).toBeGreaterThanOrEqual(12)
    for (const j of judges) expect(j.userPrompt).toContain(note)
    const saved = (store.get(`social:drafts:${day}`) as SocialPostDraft[]) ?? []
    const zodiac = saved.filter((d) => d.category === 'zodiac' && !d.series)
    expect(zodiac).toHaveLength(2)
    for (const d of zodiac) {
      expect(d.cardName).toBe('Ox rising (Water day)')
      expect(d.cardImage).not.toMatch(/caution/i)
    }
    // 공휴일이 아닌 날의 심사 프롬프트엔 날짜 메모가 없다(바이트 그대로).
    store.clear()
    llmCalls.length = 0
    await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(byKind('judge').some((j) => j.userPrompt.includes('Date note'))).toBe(false)
  })

  it('every draft brief sets the Threads closing; about half the slots close without a question', async () => {
    state.judgeFn = v2JudgeFor(1, 1)
    const day = '2026-12-26'
    await fillDailyDrafts(day, { deadlineMs: far() })
    const calls = byKind('draft')
    expect(calls.length).toBeGreaterThan(0)
    const closingOf = (u: string) => u.split('\n').filter((l) => l.startsWith('Threads closing:'))
    for (const c of calls) expect(closingOf(c.userPrompt)).toHaveLength(1)
    // 슬롯(Topic + Format)마다 하나 — 후보끼리는 같은 맺음.
    const bySlot = new Map<string, string>()
    for (const c of calls) {
      const key = `${/Topic of the day: (.*)/.exec(c.userPrompt)![1]}|${/Format: (\w+)/.exec(c.userPrompt)![1]}`
      const line = closingOf(c.userPrompt)[0]
      expect(bySlot.get(key) ?? line, key).toBe(line)
      bySlot.set(key, line)
    }
    const statements = [...bySlot.values()].filter((l) => l.includes('not a question')).length
    expect(bySlot.size).toBe(13)
    expect(statements).toBeGreaterThanOrEqual(5)
    expect(statements).toBeLessThanOrEqual(8)
  })

  it('lean mode never reads the governor and never boosts', async () => {
    state.mode = 'lean'
    state.boost = { boost: true, stage: 0 }
    await fillDailyDrafts(DATE, { deadlineMs: far() })
    expect(byKind('draft')).toHaveLength(12)
    expect((byKind('draft') as Array<{ tier?: string }>).some((c) => c.tier)).toBe(false)
  })
})
