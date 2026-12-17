/**
 * 채팅 답 언어 — 라우트 단위(owner 2026-12-17: "채팅에서 한국말로 물어보면 한국말로 대답, 제한 없음").
 *
 * 로케일 스위치는 *목 없이* 출시 기본값(KO_ENABLED=false)으로 돈다. 클라이언트는 영어 전용 사이트라
 * lang/language 를 'en' 으로 보내고, locale 쿠키도 'en' 이다. 그래도:
 *  - 마지막 질문이 한글이면 KO 시스템 프롬프트 · KO 컨텍스트(캐시 키 lang 'ko') · KO 범위 줄
 *  - 영어·한국어 외 언어면 EN 프롬프트의 '영어로만' 줄이 '사용자 언어로' 로 바뀌고 현재 턴에 한 줄
 *  - 영어면 예전과 바이트 동일(EN 프롬프트 · EN 컨텍스트 · 추가 줄 없음)
 * 채널: 운명 상담(/api/counselor/realtime) · 궁합 상담(/api/compatibility/counselor) ·
 * 타로 후속 질문(/api/tarot/followup). warm 은 메시지가 없어 사이트 로케일(en)로만 워밍한다.
 * 과금 경로는 그대로 — 언어와 무관하게 한 턴 한 번 차감.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const h = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  rateLimit: vi.fn(),
  ensureCounselorContext: vi.fn(),
  streamClaudeAsSSE: vi.fn(),
  canUseCredits: vi.fn(),
  consumeCredits: vi.fn(),
  checkAndConsumeCredits: vi.fn(),
  callClaude: vi.fn(),
  initializeApiContext: vi.fn(),
  buildCompatCounselorContext: vi.fn(),
  createFallbackSSEStream: vi.fn(),
}))

vi.mock('@/lib/auth/session', () => ({ getServerSession: h.getServerSession }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/rateLimit', () => ({ rateLimit: h.rateLimit }))
vi.mock('@/lib/destiny/counselorContextCache', () => ({
  ensureCounselorContext: h.ensureCounselorContext,
}))
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: h.streamClaudeAsSSE }))
vi.mock('@/lib/llm/claude', () => ({
  callClaude: h.callClaude,
  isClaudeAvailable: vi.fn(() => true),
}))
vi.mock('@/lib/credits/creditService', () => ({
  canUseCredits: h.canUseCredits,
  consumeCredits: h.consumeCredits,
}))
vi.mock('@/lib/credits/refundOnce', () => ({
  refundCreditsOnce: vi.fn().mockResolvedValue({ success: true }),
}))
vi.mock('@/lib/credits/creditRefund', () => ({
  refundCredits: vi.fn().mockResolvedValue({ success: true }),
}))
vi.mock('@/lib/credits/withCredits', () => ({
  checkAndConsumeCredits: h.checkAndConsumeCredits,
  creditErrorResponse: vi.fn(() => new Response('{}', { status: 402 })),
}))
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: vi.fn(() => ({
    keyFor: vi.fn(() => null),
    claim: vi.fn().mockResolvedValue(true),
    release: vi.fn().mockResolvedValue(undefined),
  })),
  idemContentTag: (t: string) => `tag:${t.length}`,
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn().mockResolvedValue(null),
  cacheSet: vi.fn().mockResolvedValue(true),
  CACHE_TTL: { MEDIUM: 3600, NATAL_CHART: 60, CALENDAR_DATA: 60 },
}))
vi.mock('@/lib/user/displayName', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/user/displayName')>('@/lib/user/displayName')
  return { ...actual, getUserDisplayName: vi.fn().mockResolvedValue(null) }
})
vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: h.initializeApiContext,
  createAuthenticatedGuard: vi.fn(() => ({})),
  withApiMiddleware: (handler: any) => (req: any) => handler(req, { userId: 'user-1' }),
  createPublicStreamGuard: (opts: any) => opts,
  extractLocale: vi.fn(() => 'en'),
}))
vi.mock('@/lib/compatibility/compatCounselorContext', () => ({
  buildCompatCounselorContext: h.buildCompatCounselorContext,
}))
vi.mock('@/lib/streaming', () => ({ createFallbackSSEStream: h.createFallbackSSEStream }))
vi.mock('@/lib/tarot/ensureReadingRecord', () => ({
  appendTarotFollowupTurns: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { KO_ENABLED } from '@/i18n/localeSwitch'
import { POST as realtimePOST } from '@/app/api/counselor/realtime/route'
import { POST as warmPOST } from '@/app/api/counselor/warm/route'
import { POST as compatPOST } from '@/app/api/compatibility/counselor/route'
import { POST as tarotFollowupPOST } from '@/app/api/tarot/followup/route'
import { buildDestinyCounselorPrompt } from '@/lib/prompts/destinyCounselorPrompt'
import { buildCompatibilityCounselorPrompt } from '@/lib/prompts/compatibilityCounselorPrompt'
import { pickTarotFollowupRules } from '@/lib/tarot/promptShared'
import { crisisMessage } from '@/lib/safety/crisis'

const KO_Q = '올해 이직해도 될까요?'
const EN_Q = 'Should I change jobs this year?'
const JA_Q = '今年転職してもいいですか？'
const HANGUL = /[가-힣]/
const BOTH = { saju: true, astro: true }
const MIRROR_LINE = '[Reply language] Write this answer in the same language as the question below.'

function post(path: string, body: unknown): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    method: 'POST',
    // 영어 전용 사이트의 실제 클라이언트 — locale 쿠키도 en.
    headers: { 'Content-Type': 'application/json', cookie: 'locale=en' },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  h.getServerSession.mockResolvedValue({ user: { id: 'user-1' } })
  h.rateLimit.mockResolvedValue({ allowed: true, headers: new Headers() })
  h.canUseCredits.mockResolvedValue({ allowed: true })
  h.consumeCredits.mockResolvedValue({ success: true })
  h.checkAndConsumeCredits.mockResolvedValue({
    allowed: true,
    userId: 'user-1',
    chargedAs: 'reading',
  })
  h.ensureCounselorContext.mockImplementation(async (_b, _u, lang: 'ko' | 'en') => ({
    stableContext: `<birth_data>ctx-${lang}</birth_data>`,
    dailyContext: `daily-${lang}`,
  }))
  h.streamClaudeAsSSE.mockResolvedValue(new NextResponse('stream-ok'))
  h.callClaude.mockResolvedValue({ text: 'answer' })
  h.initializeApiContext.mockResolvedValue({
    context: { userId: 'user-1', locale: 'en', isAuthenticated: true },
    error: undefined,
  })
  h.buildCompatCounselorContext.mockImplementation(async (input: { lang: 'ko' | 'en' }) => ({
    stable: `compat-${input.lang}`,
    timing: '',
    cachedUserContext: `compat-ctx-${input.lang}`,
  }))
  h.createFallbackSSEStream.mockImplementation(
    (payload: { content: string }) => new Response(JSON.stringify(payload))
  )
})

it('the site stays EN-only while these tests run', () => {
  expect(KO_ENABLED).toBe(false)
})

// ── 운명 상담 ───────────────────────────────────────────────────────────────────
describe('/api/counselor/realtime — reply language follows the latest message', () => {
  const base = {
    birthDate: '1990-05-15',
    birthTime: '14:30',
    gender: 'female',
    latitude: 40.7128,
    longitude: -74.006,
    timezone: 'America/New_York',
    userTimezone: 'America/New_York',
    lang: 'en',
    sources: BOTH,
  }
  const send = async (messages: Array<{ role: string; content: string }>) => {
    const res = await realtimePOST(post('/api/counselor/realtime', { ...base, messages }))
    expect(res.status).toBe(200)
    return h.streamClaudeAsSSE.mock.calls[0]?.[0] as {
      systemPrompt: string
      userPrompt: string
      cachedUserContext: string
      priorTurns: Array<{ role: string; content: string }>
    }
  }

  it('Korean question → KO system prompt, KO context (lang ko cache key), KO scope line', async () => {
    const arg = await send([{ role: 'user', content: KO_Q }])
    expect(h.ensureCounselorContext).toHaveBeenCalledTimes(1)
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('ko')
    expect(arg.systemPrompt).toBe(buildDestinyCounselorPrompt('ko', BOTH))
    expect(arg.cachedUserContext).toBe('<birth_data>ctx-ko</birth_data>')
    expect(arg.userPrompt).toContain('<daily_context>\ndaily-ko\n</daily_context>')
    expect(arg.userPrompt).toContain('[이번 답변 범위] 사주·점성 둘 다, 한 이야기로.')
    expect(arg.userPrompt).toContain('[오늘 기준 만나이]')
    expect(arg.userPrompt).not.toContain('[Reply language]')
    expect(arg.userPrompt.endsWith(KO_Q)).toBe(true)
    // 과금은 그대로 — 한 턴 한 번.
    expect(h.consumeCredits).toHaveBeenCalledTimes(1)
  })

  it('English question → EN prompt and EN context, byte-identical to before (no extra line)', async () => {
    const arg = await send([{ role: 'user', content: EN_Q }])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('en')
    expect(arg.systemPrompt).toBe(buildDestinyCounselorPrompt('en', BOTH))
    expect(arg.cachedUserContext).toBe('<birth_data>ctx-en</birth_data>')
    expect(arg.userPrompt).toContain('[Scope for THIS answer] Use both saju and astrology')
    expect(arg.userPrompt).not.toContain('[Reply language]')
    expect(HANGUL.test(arg.userPrompt)).toBe(false)
  })

  it('Japanese question → EN context + "reply in the user\'s language" prompt and turn line', async () => {
    const arg = await send([{ role: 'user', content: JA_Q }])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('en')
    expect(arg.systemPrompt).toBe(
      buildDestinyCounselorPrompt('en', BOTH, { mirrorUserLanguage: true })
    )
    expect(arg.systemPrompt).not.toContain('Always respond in English only')
    expect(arg.systemPrompt).toContain(
      'Respond in the language the user wrote their latest message in'
    )
    // The route folds full-width punctuation (？ → ?) before the prompt; the question body stays.
    expect(arg.userPrompt).toContain(`${MIRROR_LINE}\n\n今年転職してもいいですか`)
  })

  it('switching language mid-chat: only the latest message decides', async () => {
    const toEn = await send([
      { role: 'user', content: KO_Q },
      { role: 'assistant', content: '올해는 흐름이 좋아요.' },
      { role: 'user', content: EN_Q },
    ])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('en')
    expect(toEn.systemPrompt).toBe(buildDestinyCounselorPrompt('en', BOTH))

    vi.clearAllMocks()
    h.getServerSession.mockResolvedValue({ user: { id: 'user-1' } })
    h.rateLimit.mockResolvedValue({ allowed: true, headers: new Headers() })
    h.canUseCredits.mockResolvedValue({ allowed: true })
    h.consumeCredits.mockResolvedValue({ success: true })
    h.streamClaudeAsSSE.mockResolvedValue(new NextResponse('stream-ok'))
    const toKo = await send([
      { role: 'user', content: EN_Q },
      { role: 'assistant', content: 'This year looks good.' },
      { role: 'user', content: KO_Q },
    ])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('ko')
    expect(toKo.systemPrompt).toBe(buildDestinyCounselorPrompt('ko', BOTH))
  })

  it('Korean distress gets the Korean crisis message (nothing streamed or charged)', async () => {
    const res = await realtimePOST(
      post('/api/counselor/realtime', {
        ...base,
        messages: [{ role: 'user', content: '요즘 너무 힘들어서 죽고 싶어요' }],
      })
    )
    expect(await res.json()).toEqual({ message: crisisMessage('ko') })
    expect(h.streamClaudeAsSSE).not.toHaveBeenCalled()
    expect(h.consumeCredits).not.toHaveBeenCalled()
  })

  it('warm has no message yet → warms with the site locale (en)', async () => {
    const res = await warmPOST(post('/api/counselor/warm', { ...base, lang: 'ko' }))
    expect(res.status).toBe(200)
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('en')
  })
})

// ── 궁합 상담 ───────────────────────────────────────────────────────────────────
describe('/api/compatibility/counselor — reply language follows the latest message', () => {
  const persons = [
    {
      name: 'Ann',
      date: '1990-05-15',
      time: '14:30',
      gender: 'female',
      timeZone: 'America/New_York',
      latitude: 40.7128,
      longitude: -74.006,
    },
    {
      name: 'Ben',
      date: '1988-11-02',
      time: '08:10',
      gender: 'male',
      timeZone: 'America/New_York',
      latitude: 40.7128,
      longitude: -74.006,
      relation: 'lover',
    },
  ]
  const send = async (question: string) => {
    const res = await compatPOST(
      post('/api/compatibility/counselor', {
        persons,
        lang: 'en',
        sources: BOTH,
        messages: [{ role: 'user', content: question }],
        userTimezone: 'America/New_York',
      })
    )
    expect(res.status).toBe(200)
    return h.streamClaudeAsSSE.mock.calls[0]?.[0] as {
      systemPrompt: string
      userPrompt: string
      cachedUserContext: string
    }
  }
  const KO_COMPAT_Q = '우리 둘 궁합 어때요? 결혼해도 괜찮을까요?'

  it('Korean question → KO system prompt and KO compat context', async () => {
    const arg = await send(KO_COMPAT_Q)
    expect(h.buildCompatCounselorContext.mock.calls[0][0].lang).toBe('ko')
    expect(arg.systemPrompt.startsWith(buildCompatibilityCounselorPrompt('ko', BOTH))).toBe(true)
    expect(arg.systemPrompt).toContain('반드시 한국어로만 답한다')
    expect(arg.cachedUserContext).toBe('compat-ctx-ko')
    expect(arg.userPrompt).toBe(KO_COMPAT_Q)
    expect(h.consumeCredits).toHaveBeenCalledTimes(1)
  })

  it('English question → EN system prompt and EN context, no extra line', async () => {
    const arg = await send('How compatible are we? Should we get married?')
    expect(h.buildCompatCounselorContext.mock.calls[0][0].lang).toBe('en')
    expect(arg.systemPrompt.startsWith(buildCompatibilityCounselorPrompt('en', BOTH))).toBe(true)
    expect(arg.cachedUserContext).toBe('compat-ctx-en')
    expect(arg.userPrompt).toBe('How compatible are we? Should we get married?')
  })

  it('Spanish question → EN context + reply-in-user-language prompt and turn line', async () => {
    const q = '¿Somos compatibles? ¿Deberíamos casarnos este año?'
    const arg = await send(q)
    expect(h.buildCompatCounselorContext.mock.calls[0][0].lang).toBe('en')
    expect(
      arg.systemPrompt.startsWith(
        buildCompatibilityCounselorPrompt('en', BOTH, { mirrorUserLanguage: true })
      )
    ).toBe(true)
    expect(arg.systemPrompt).not.toContain('Always respond in English only')
    expect(arg.userPrompt).toBe(`${MIRROR_LINE}\n\n${q}`)
  })
})

// ── 타로 후속 질문 ───────────────────────────────────────────────────────────────
describe('/api/tarot/followup — reply language follows the follow-up question', () => {
  const body = {
    spreadTitle: 'Past-Present-Future',
    originalQuestion: 'What does my career hold?',
    cards: [
      { position: 'Past', positionKo: '과거', name: 'The Fool', nameKo: '바보', isReversed: false },
    ],
    language: 'en',
  }
  const send = async (question: string) => {
    const res = await tarotFollowupPOST(post('/api/tarot/followup', { ...body, question }))
    expect(res.status).toBe(200)
    return h.callClaude.mock.calls[0]?.[0] as {
      systemPrompt: string
      userPrompt: string
      cachedUserContext: string
    }
  }

  it('Korean follow-up → KO rules, KO card names, KO question frame', async () => {
    const arg = await send('그 사람 마음은 어때요?')
    expect(arg.systemPrompt).toBe(pickTarotFollowupRules('ko'))
    expect(arg.cachedUserContext).toContain('1. [과거] 바보')
    expect(arg.userPrompt).toBe('# 후속 질문\n그 사람 마음은 어때요?\n\n# 답변')
    expect(h.checkAndConsumeCredits).toHaveBeenCalledTimes(1)
  })

  it('English follow-up → EN rules unchanged', async () => {
    const arg = await send('How does the other person feel?')
    expect(arg.systemPrompt).toBe(pickTarotFollowupRules('en'))
    expect(arg.cachedUserContext).toContain('1. [Past] The Fool')
    expect(arg.userPrompt).toBe('# Follow-up question\nHow does the other person feel?\n\n# Answer')
  })

  it('Japanese follow-up → EN rules with the reply-in-user-language intro + turn line', async () => {
    const q = 'あの人の気持ちはどうですか？'
    const arg = await send(q)
    expect(arg.systemPrompt).toBe(pickTarotFollowupRules('en', { mirrorUserLanguage: true }))
    expect(arg.systemPrompt).not.toContain('Always respond in English only')
    expect(arg.userPrompt).toBe(`${MIRROR_LINE}\n\n# Follow-up question\n${q}\n\n# Answer`)
  })
})
