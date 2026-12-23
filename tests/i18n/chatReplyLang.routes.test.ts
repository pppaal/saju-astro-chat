/**
 * 채팅 답 언어 — 라우트 단위(owner 2026-12-17: "채팅에서 한국말로 물어보면 한국말로 대답, 제한 없음").
 *
 * 로케일 스위치는 *목 없이* 출시 기본값(KO_ENABLED=false)으로 돈다. 클라이언트는 영어 전용 사이트라
 * lang/language 를 'en' 으로 보내고, locale 쿠키도 'en' 이다. 그래도:
 *  - 마지막 질문이 한글이면 KO 시스템 프롬프트 · KO 컨텍스트(캐시 키 lang 'ko') · KO 범위 줄
 *  - 영어·한국어 외 언어면 EN 프롬프트의 '영어로만' 줄이 '사용자 언어로' 로 바뀌고 현재 턴에 한 줄
 *  - 영어면 예전과 바이트 동일(EN 프롬프트 · EN 컨텍스트 · 추가 줄 없음)
 *  - 영어 차트 용어를 섞은 한국어 문장("Mercury retrograde 언제 끝나?")도 한국어 — 대화 중간에도
 *  - 판단 불가 메시지(ㅠㅠ · ??)와 한글 섞인 영어 문장은 앞 사용자 메시지 언어
 *  - 영어 문장을 붙여 넣고 한국어로 묻거나 "한국어로 설명해줘" 하면 한국어 — 첫 메시지든 영어 대화 중이든
 *  - 영어 대화 속 "Future with 지훈?"(전치사 + 한글 이름)은 영어 그대로
 *  - 영어 화면 이름표("Yang Fire 성격?" · "Mean Node 의미?")를 쓴 한국어 질문은 한국어
 *  - "한 장 더 뽑기" 자동 메시지(영어)는 앞 사용자 메시지 언어를 따른다
 *  - 한국어 위기 안내에도 미국 988 이 남는다(영어 전용 사이트 = 미국 사용자), 한국 번호는 109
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
import { buildClarifierUserMessage } from '@/lib/tarot/drawClarifierCard'

const KO_Q = '올해 이직해도 될까요?'
const EN_Q = 'Should I change jobs this year?'
const JA_Q = '今年転職してもいいですか？'
const HANGUL = /[가-힣]/
const BOTH = { saju: true, astro: true }
const MIRROR_LINE = '[Reply language] Write this answer in the same language as the question below.'
// 영어 전용 화면의 용어를 그대로 쓴 한국어 질문 — 글자 비율로는 영어지만 문장 틀이 한국어다.
const MIXED_Q = 'Mercury retrograde 언제 끝나?'
// 영어 문장을 붙여 넣거나 영어로 말을 꺼낸 뒤 한국어로 묻거나 한국어 답을 부탁한 메시지 — 한국어.
const EN_THEN_KO = [
  'Can you explain that again? 한국어로 설명해줘',
  'Your chart says you should avoid big decisions this month 이게 무슨 뜻이에요?',
  'It says my Day Master is Yang Fire. 이게 좋은 거예요?',
  '영어 잘 못해요. what is my day master?',
]
// 영어 대화 속 짧은 영어 질문 + 한글 이름 — 영어(전치사가 한글 이름을 부린다).
const EN_WITH_NAME = ['Future with 지훈?', 'Career with 삼성?', 'Compatibility with 서연?']
// 영어 화면의 이름표(일간 "Yang Fire", 노드 "Mean Node")를 쓴 짧은 한국어 질문 — 한국어.
const KO_WITH_LABEL = ['Yang Fire 성격?', 'Yang Earth Day Master 의미?', 'Mean Node 의미?']
// "한 장 더 뽑기" 버튼(또는 타로 후속 입력의 "한 장 더 뽑아줘")이 보내는 자동 메시지 — 사이트 로케일(영어)로
// 만들어진다. 사용자가 쓴 언어가 아니므로 앞 사용자 메시지가 답 언어를 정한다.
const CLARIFIER_MSG = buildClarifierUserMessage(
  { name: 'The Moon', nameKo: '달', image: '/cards/major/18-moon.webp', isReversed: true },
  'en'
)
// 그 머리말의 고정 부분("🃏 … : ") — 프롬프트는 카드 이름 자리를 **CardName**/**카드명** 으로 적는다.
const clarifierLead = (lang: 'ko' | 'en') => {
  const msg = buildClarifierUserMessage(
    { name: 'The Moon', nameKo: '달', image: '/cards/major/18-moon.webp', isReversed: false },
    lang
  )
  return msg.slice(0, msg.indexOf('**'))
}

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

  it('Korean distress gets the Korean crisis message as an SSE frame, with US 988 and KR 109', async () => {
    const res = await realtimePOST(
      post('/api/counselor/realtime', {
        ...base,
        messages: [{ role: 'user', content: '요즘 너무 힘들어서 죽고 싶어요' }],
      })
    )
    expect(res.status).toBe(200)
    // SSE 한 프레임 + 완결 표시 헤더 — 예전 JSON {message} 는 상담 클라이언트가 읽지 못했다.
    expect(h.createFallbackSSEStream).toHaveBeenCalledWith(
      { content: crisisMessage('ko'), done: true },
      { 'X-Counselor-Fallback': '1' }
    )
    const sent = h.createFallbackSSEStream.mock.calls[0][0].content as string
    expect(HANGUL.test(sent)).toBe(true)
    // 영어 전용 사이트의 사용자는 미국에 있다 — 한국어 안내에도 988 이 남아야 한다.
    expect(sent).toContain('988')
    expect(sent).toContain('109')
    expect(sent).not.toContain('1393')
    expect(h.streamClaudeAsSSE).not.toHaveBeenCalled()
    expect(h.consumeCredits).not.toHaveBeenCalled()
  })

  it('Korean sentence with English chart terms → KO prompt and KO context', async () => {
    const q = '내 sun sign이 Taurus고 moon이 Scorpio인데 연애는?'
    const arg = await send([{ role: 'user', content: q }])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('ko')
    expect(arg.systemPrompt).toBe(buildDestinyCounselorPrompt('ko', BOTH))
    expect(arg.cachedUserContext).toBe('<birth_data>ctx-ko</birth_data>')
  })

  it('mid-conversation: KO question → answer → "Mercury retrograde 언제 끝나?" keeps KO prompt and context', async () => {
    const arg = await send([
      { role: 'user', content: KO_Q },
      { role: 'assistant', content: '올해는 흐름이 좋아요.' },
      { role: 'user', content: MIXED_Q },
    ])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('ko')
    expect(arg.systemPrompt).toBe(buildDestinyCounselorPrompt('ko', BOTH))
    expect(arg.systemPrompt).not.toContain('English only')
    expect(arg.cachedUserContext).toBe('<birth_data>ctx-ko</birth_data>')
    expect(arg.userPrompt).toContain('[이번 답변 범위] 사주·점성 둘 다, 한 이야기로.')
    expect(arg.userPrompt.endsWith(MIXED_Q)).toBe(true)
  })

  it.each(['Saturn return 언제야?', 'Moon sign 뭐야?', 'Day Master 뭐야?'])(
    'a fresh chat opening with %j (English UI terms, Korean sentence) → KO prompt',
    async (q) => {
      const arg = await send([{ role: 'user', content: q }])
      expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('ko')
      expect(arg.systemPrompt).toBe(buildDestinyCounselorPrompt('ko', BOTH))
    }
  )

  it.each(EN_THEN_KO)(
    'English line + Korean question or request %j → KO prompt, fresh chat and after an English turn',
    async (q) => {
      const fresh = await send([{ role: 'user', content: q }])
      expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('ko')
      expect(fresh.systemPrompt).toBe(buildDestinyCounselorPrompt('ko', BOTH))
      expect(fresh.systemPrompt).not.toContain('English only')

      vi.clearAllMocks()
      h.streamClaudeAsSSE.mockResolvedValue(new NextResponse('stream-ok'))
      const afterEn = await send([
        { role: 'user', content: EN_Q },
        { role: 'assistant', content: 'This year looks good.' },
        { role: 'user', content: q },
      ])
      expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('ko')
      expect(afterEn.systemPrompt).toBe(buildDestinyCounselorPrompt('ko', BOTH))
      expect(afterEn.cachedUserContext).toBe('<birth_data>ctx-ko</birth_data>')
    }
  )

  it.each(EN_WITH_NAME)(
    'English chat: %j (English preposition + Korean name) keeps the EN prompt, byte-identical',
    async (q) => {
      const arg = await send([
        { role: 'user', content: EN_Q },
        { role: 'assistant', content: 'This year looks good.' },
        { role: 'user', content: q },
      ])
      expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('en')
      expect(arg.systemPrompt).toBe(buildDestinyCounselorPrompt('en', BOTH))
      expect(arg.cachedUserContext).toBe('<birth_data>ctx-en</birth_data>')
      expect(arg.userPrompt).not.toContain('[Reply language]')
    }
  )

  it('Korean chat: an explicit request for English ("Please reply in English. …") → EN prompt', async () => {
    const arg = await send([
      { role: 'user', content: KO_Q },
      { role: 'assistant', content: '올해는 흐름이 좋아요.' },
      { role: 'user', content: 'Please reply in English. Is 2027 good for 결혼?' },
    ])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('en')
    expect(arg.systemPrompt).toBe(buildDestinyCounselorPrompt('en', BOTH))
  })

  it('an English sentence quoting Korean stays English in a fresh chat, Korean inside a Korean chat', async () => {
    const q = 'Is 이직 good this year?'
    const fresh = await send([{ role: 'user', content: q }])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('en')
    expect(fresh.systemPrompt).toBe(buildDestinyCounselorPrompt('en', BOTH))

    vi.clearAllMocks()
    h.getServerSession.mockResolvedValue({ user: { id: 'user-1' } })
    h.rateLimit.mockResolvedValue({ allowed: true, headers: new Headers() })
    h.canUseCredits.mockResolvedValue({ allowed: true })
    h.consumeCredits.mockResolvedValue({ success: true })
    h.streamClaudeAsSSE.mockResolvedValue(new NextResponse('stream-ok'))
    const inKo = await send([
      { role: 'user', content: KO_Q },
      { role: 'assistant', content: '올해는 흐름이 좋아요.' },
      { role: 'user', content: q },
    ])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('ko')
    expect(inKo.systemPrompt).toBe(buildDestinyCounselorPrompt('ko', BOTH))
  })

  it('undecidable latest message (ㅠㅠ) keeps the language of the earlier user turn', async () => {
    const ko = await send([
      { role: 'user', content: KO_Q },
      { role: 'assistant', content: '올해는 흐름이 좋아요.' },
      { role: 'user', content: 'ㅠㅠ' },
    ])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('ko')
    expect(ko.systemPrompt).toBe(buildDestinyCounselorPrompt('ko', BOTH))

    vi.clearAllMocks()
    h.getServerSession.mockResolvedValue({ user: { id: 'user-1' } })
    h.rateLimit.mockResolvedValue({ allowed: true, headers: new Headers() })
    h.canUseCredits.mockResolvedValue({ allowed: true })
    h.consumeCredits.mockResolvedValue({ success: true })
    h.streamClaudeAsSSE.mockResolvedValue(new NextResponse('stream-ok'))
    const en = await send([
      { role: 'user', content: EN_Q },
      { role: 'assistant', content: 'This year looks good.' },
      { role: 'user', content: '??' },
    ])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('en')
    expect(en.systemPrompt).toBe(buildDestinyCounselorPrompt('en', BOTH))
  })

  it.each(KO_WITH_LABEL)(
    'a fresh chat opening with %j (Day Master / node label, Korean question) → KO prompt and context',
    async (q) => {
      const arg = await send([{ role: 'user', content: q }])
      expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('ko')
      expect(arg.systemPrompt).toBe(buildDestinyCounselorPrompt('ko', BOTH))
      expect(arg.systemPrompt).not.toContain('English only')
      expect(arg.cachedUserContext).toBe('<birth_data>ctx-ko</birth_data>')
    }
  )

  it('the clarifier button in a Korean chat keeps the KO prompt and context', async () => {
    const arg = await send([
      { role: 'user', content: KO_Q },
      { role: 'assistant', content: '올해는 흐름이 좋아요.' },
      { role: 'user', content: CLARIFIER_MSG },
    ])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('ko')
    expect(arg.systemPrompt).toBe(buildDestinyCounselorPrompt('ko', BOTH))
    expect(arg.systemPrompt).not.toContain('English only')
    expect(arg.cachedUserContext).toBe('<birth_data>ctx-ko</birth_data>')
    // 영어 사이트의 버튼은 영어 머리말을 보낸다 — KO 프롬프트의 제품 약속이 그 머리말을 보충 카드로 안다
    // (한국어 사이트가 보낼 한국어 머리말과 함께).
    expect(arg.userPrompt).toContain(clarifierLead('en'))
    expect(arg.systemPrompt).toContain(`"${clarifierLead('en')}**CardName**"`)
    expect(arg.systemPrompt).toContain(`"${clarifierLead('ko')}**카드명**"`)
  })

  it('the clarifier button in an English chat keeps the EN prompt, byte-identical', async () => {
    const arg = await send([
      { role: 'user', content: EN_Q },
      { role: 'assistant', content: 'This year looks good.' },
      { role: 'user', content: CLARIFIER_MSG },
    ])
    expect(h.ensureCounselorContext.mock.calls[0][2]).toBe('en')
    expect(arg.systemPrompt).toBe(buildDestinyCounselorPrompt('en', BOTH))
    expect(arg.cachedUserContext).toBe('<birth_data>ctx-en</birth_data>')
    expect(arg.userPrompt).not.toContain('[Reply language]')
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
  const sendTurns = async (messages: Array<{ role: string; content: string }>) => {
    const res = await compatPOST(
      post('/api/compatibility/counselor', {
        persons,
        lang: 'en',
        sources: BOTH,
        messages,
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
  const send = (question: string) => sendTurns([{ role: 'user', content: question }])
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

  it("undecidable latest message (??) keeps the earlier Korean question's language", async () => {
    const arg = await sendTurns([
      { role: 'user', content: KO_COMPAT_Q },
      { role: 'assistant', content: '두 분은 잘 맞는 편이에요.' },
      { role: 'user', content: '??' },
    ])
    expect(h.buildCompatCounselorContext.mock.calls[0][0].lang).toBe('ko')
    expect(arg.systemPrompt.startsWith(buildCompatibilityCounselorPrompt('ko', BOTH))).toBe(true)
  })

  it('mid-conversation: KO question → answer → "Mercury retrograde 언제 끝나?" keeps KO prompt and context', async () => {
    const arg = await sendTurns([
      { role: 'user', content: KO_COMPAT_Q },
      { role: 'assistant', content: '두 분은 잘 맞는 편이에요.' },
      { role: 'user', content: MIXED_Q },
    ])
    expect(h.buildCompatCounselorContext.mock.calls[0][0].lang).toBe('ko')
    expect(arg.systemPrompt.startsWith(buildCompatibilityCounselorPrompt('ko', BOTH))).toBe(true)
    expect(arg.systemPrompt).toContain('반드시 한국어로만 답한다')
    expect(arg.cachedUserContext).toBe('compat-ctx-ko')
    expect(arg.userPrompt).toBe(MIXED_Q)
  })

  it('"Venus retrograde 조심해야 돼?" after a Korean first question → KO', async () => {
    const arg = await sendTurns([
      { role: 'user', content: KO_COMPAT_Q },
      { role: 'assistant', content: '두 분은 잘 맞는 편이에요.' },
      { role: 'user', content: 'Venus retrograde 조심해야 돼?' },
    ])
    expect(h.buildCompatCounselorContext.mock.calls[0][0].lang).toBe('ko')
    expect(arg.systemPrompt.startsWith(buildCompatibilityCounselorPrompt('ko', BOTH))).toBe(true)
  })

  it.each(EN_THEN_KO)(
    'English line + Korean question or request %j after an English turn → KO',
    async (q) => {
      const arg = await sendTurns([
        { role: 'user', content: 'How compatible are we?' },
        { role: 'assistant', content: 'You two balance each other well.' },
        { role: 'user', content: q },
      ])
      expect(h.buildCompatCounselorContext.mock.calls[0][0].lang).toBe('ko')
      expect(arg.systemPrompt.startsWith(buildCompatibilityCounselorPrompt('ko', BOTH))).toBe(true)
      expect(arg.cachedUserContext).toBe('compat-ctx-ko')
    }
  )

  it.each(EN_WITH_NAME)('English chat: %j keeps the EN prompt and context', async (q) => {
    const arg = await sendTurns([
      { role: 'user', content: 'How compatible are we?' },
      { role: 'assistant', content: 'You two balance each other well.' },
      { role: 'user', content: q },
    ])
    expect(h.buildCompatCounselorContext.mock.calls[0][0].lang).toBe('en')
    expect(arg.systemPrompt.startsWith(buildCompatibilityCounselorPrompt('en', BOTH))).toBe(true)
    expect(arg.cachedUserContext).toBe('compat-ctx-en')
    expect(arg.userPrompt).toBe(q)
  })

  it.each(KO_WITH_LABEL)('a fresh chat opening with %j → KO prompt and context', async (q) => {
    const arg = await send(q)
    expect(h.buildCompatCounselorContext.mock.calls[0][0].lang).toBe('ko')
    expect(arg.systemPrompt.startsWith(buildCompatibilityCounselorPrompt('ko', BOTH))).toBe(true)
    expect(arg.cachedUserContext).toBe('compat-ctx-ko')
  })

  it('the clarifier button in a Korean chat keeps KO; in an English chat keeps EN', async () => {
    const ko = await sendTurns([
      { role: 'user', content: KO_COMPAT_Q },
      { role: 'assistant', content: '두 분은 잘 맞는 편이에요.' },
      { role: 'user', content: CLARIFIER_MSG },
    ])
    expect(h.buildCompatCounselorContext.mock.calls[0][0].lang).toBe('ko')
    expect(ko.systemPrompt.startsWith(buildCompatibilityCounselorPrompt('ko', BOTH))).toBe(true)
    expect(ko.systemPrompt).toContain('반드시 한국어로만 답한다')
    expect(ko.cachedUserContext).toBe('compat-ctx-ko')

    vi.clearAllMocks()
    h.streamClaudeAsSSE.mockResolvedValue(new NextResponse('stream-ok'))
    const en = await sendTurns([
      { role: 'user', content: 'How compatible are we?' },
      { role: 'assistant', content: 'You two balance each other well.' },
      { role: 'user', content: CLARIFIER_MSG },
    ])
    expect(h.buildCompatCounselorContext.mock.calls[0][0].lang).toBe('en')
    expect(en.systemPrompt.startsWith(buildCompatibilityCounselorPrompt('en', BOTH))).toBe(true)
    expect(en.cachedUserContext).toBe('compat-ctx-en')
    // 궁합 라우트는 턴의 줄바꿈을 한 칸으로 접는다 — 머리말과 카드 이름은 그대로.
    expect(en.userPrompt).toContain('🃏 One more clarifier card drawn: **The Moon (reversed)**')
    expect(en.userPrompt).not.toContain('[Reply language]')
  })

  it('distress in the attached file → crisis notice (no AI call)', async () => {
    const res = await compatPOST(
      post('/api/compatibility/counselor', {
        persons,
        lang: 'en',
        sources: BOTH,
        messages: [{ role: 'user', content: 'How compatible are we?' }],
        cvText: 'My diary. I don\u2019t want to be here anymore.',
        userTimezone: 'America/New_York',
      })
    )
    expect(res.status).toBe(200)
    expect(h.createFallbackSSEStream.mock.calls[0][0].content).toBe(crisisMessage('en'))
    expect(h.streamClaudeAsSSE).not.toHaveBeenCalled()
  })

  it('Korean distress → Korean crisis notice that still lists US 988 (nothing charged)', async () => {
    const res = await compatPOST(
      post('/api/compatibility/counselor', {
        persons,
        lang: 'en',
        sources: BOTH,
        messages: [{ role: 'user', content: '그 사람 때문에 죽고 싶어요' }],
        userTimezone: 'America/New_York',
      })
    )
    expect(res.status).toBe(200)
    const sent = h.createFallbackSSEStream.mock.calls[0][0].content as string
    expect(sent).toBe(crisisMessage('ko'))
    expect(sent).toContain('988')
    expect(sent).toContain('109')
    expect(sent).not.toContain('1393')
    expect(h.streamClaudeAsSSE).not.toHaveBeenCalled()
    expect(h.consumeCredits).not.toHaveBeenCalled()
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
  const send = async (question: string, extra: Record<string, unknown> = {}) => {
    const res = await tarotFollowupPOST(
      post('/api/tarot/followup', { ...body, ...extra, question })
    )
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

  it('undecidable follow-up (ㅠㅠ) keeps the language of the earlier follow-up or reading question', async () => {
    const fromHistory = await send('ㅠㅠ', {
      history: [
        { role: 'user', content: '그 사람 마음은 어때요?' },
        { role: 'assistant', content: '아직 망설이는 마음이 보여요.' },
      ],
    })
    expect(fromHistory.systemPrompt).toBe(pickTarotFollowupRules('ko'))

    vi.clearAllMocks()
    h.checkAndConsumeCredits.mockResolvedValue({
      allowed: true,
      userId: 'user-1',
      chargedAs: 'reading',
    })
    h.callClaude.mockResolvedValue({ text: 'answer' })
    const fromReading = await send('ㅠㅠ', { originalQuestion: '올해 연애운 어때요?' })
    expect(fromReading.systemPrompt).toBe(pickTarotFollowupRules('ko'))

    vi.clearAllMocks()
    h.checkAndConsumeCredits.mockResolvedValue({
      allowed: true,
      userId: 'user-1',
      chargedAs: 'reading',
    })
    h.callClaude.mockResolvedValue({ text: 'answer' })
    // 기본 body 의 원래 질문은 영어 — 영어 규칙 그대로.
    const en = await send('ㅠㅠ')
    expect(en.systemPrompt).toBe(pickTarotFollowupRules('en'))
  })

  it('mid-conversation: KO reading question → answer → "Mercury retrograde 언제 끝나?" keeps KO rules and cards', async () => {
    const arg = await send(MIXED_Q, {
      originalQuestion: '그 사람이 다시 연락할까요?',
      history: [
        { role: 'user', content: '그 사람 마음은 어때요?' },
        { role: 'assistant', content: '아직 망설이는 마음이 보여요.' },
      ],
    })
    expect(arg.systemPrompt).toBe(pickTarotFollowupRules('ko'))
    expect(arg.systemPrompt).not.toContain('English only')
    expect(arg.cachedUserContext).toContain('1. [과거] 바보')
    expect(arg.userPrompt).toBe(`# 후속 질문\n${MIXED_Q}\n\n# 답변`)
    expect(h.checkAndConsumeCredits).toHaveBeenCalledTimes(1)
  })

  it('"Moon sign 뭐야?" right after a Korean first reading → KO rules', async () => {
    const arg = await send('Moon sign 뭐야?', { originalQuestion: '그 사람이 다시 연락할까요?' })
    expect(arg.systemPrompt).toBe(pickTarotFollowupRules('ko'))
  })

  it.each(EN_THEN_KO)(
    'English reading and follow-up, then %j → KO rules and KO cards',
    async (q) => {
      const arg = await send(q, {
        history: [
          { role: 'user', content: 'How does the other person feel?' },
          { role: 'assistant', content: 'They still seem unsure.' },
        ],
      })
      expect(arg.systemPrompt).toBe(pickTarotFollowupRules('ko'))
      expect(arg.cachedUserContext).toContain('1. [과거] 바보')
      expect(arg.userPrompt).toBe(`# 후속 질문\n${q}\n\n# 답변`)
    }
  )

  it.each(EN_WITH_NAME)('English reading: follow-up %j keeps the EN rules', async (q) => {
    const arg = await send(q, {
      history: [
        { role: 'user', content: 'How does the other person feel?' },
        { role: 'assistant', content: 'They still seem unsure.' },
      ],
    })
    expect(arg.systemPrompt).toBe(pickTarotFollowupRules('en'))
    expect(arg.cachedUserContext).toContain('1. [Past] The Fool')
    expect(arg.userPrompt).toBe(`# Follow-up question\n${q}\n\n# Answer`)
  })

  it('"Yang Fire 성격?" as the first follow-up of an English reading → KO rules', async () => {
    const arg = await send('Yang Fire 성격?')
    expect(arg.systemPrompt).toBe(pickTarotFollowupRules('ko'))
    expect(arg.cachedUserContext).toContain('1. [과거] 바보')
  })

  it('the clarifier draw after a Korean reading keeps KO rules and KO cards', async () => {
    const arg = await send(CLARIFIER_MSG, {
      originalQuestion: '그 사람이 다시 연락할까요?',
      history: [
        { role: 'user', content: '언제쯤 연락 올까요?' },
        { role: 'assistant', content: '2-3주 안에 올 것 같아요.' },
      ],
    })
    expect(arg.systemPrompt).toBe(pickTarotFollowupRules('ko'))
    expect(arg.systemPrompt).not.toContain('English only')
    expect(arg.cachedUserContext).toContain('1. [과거] 바보')
    expect(arg.userPrompt).toBe(`# 후속 질문\n${CLARIFIER_MSG}\n\n# 답변`)
    // 과금은 그대로 — 한 번.
    expect(h.checkAndConsumeCredits).toHaveBeenCalledTimes(1)
  })

  it('the clarifier draw as the first follow-up of a Korean question (no history) → KO rules', async () => {
    const arg = await send(CLARIFIER_MSG, { originalQuestion: '그 사람이 다시 연락할까요?' })
    expect(arg.systemPrompt).toBe(pickTarotFollowupRules('ko'))
  })

  it('the clarifier draw after an English reading keeps the EN rules, byte-identical', async () => {
    const arg = await send(CLARIFIER_MSG, {
      history: [
        { role: 'user', content: 'How does the other person feel?' },
        { role: 'assistant', content: 'They still seem unsure.' },
      ],
    })
    expect(arg.systemPrompt).toBe(pickTarotFollowupRules('en'))
    expect(arg.cachedUserContext).toContain('1. [Past] The Fool')
    expect(arg.userPrompt).toBe(`# Follow-up question\n${CLARIFIER_MSG}\n\n# Answer`)
  })

  it.each([
    ['the first question', { originalQuestion: 'I want to die' }],
    [
      'an earlier follow-up',
      {
        history: [
          { role: 'user', content: 'I don\u2019t want to be here anymore' },
          { role: 'assistant', content: 'The Fool points to a fresh start.' },
        ],
      },
    ],
  ])('distress in %s → crisis answer (nothing charged)', async (_where, extra) => {
    const res = await tarotFollowupPOST(
      post('/api/tarot/followup', { ...body, question: 'What about next month?', ...extra })
    )
    expect(((await res.json()) as { answer: string }).answer).toBe(crisisMessage('en'))
    expect(h.callClaude).not.toHaveBeenCalled()
    expect(h.checkAndConsumeCredits).not.toHaveBeenCalled()
  })

  it('Korean distress → Korean crisis answer that still lists US 988 (nothing charged)', async () => {
    const res = await tarotFollowupPOST(
      post('/api/tarot/followup', { ...body, question: '요즘 너무 힘들어서 죽고 싶어요' })
    )
    const { answer } = (await res.json()) as { answer: string }
    expect(answer).toBe(crisisMessage('ko'))
    expect(answer).toContain('988')
    expect(answer).toContain('109')
    expect(answer).not.toContain('1393')
    expect(h.callClaude).not.toHaveBeenCalled()
    expect(h.checkAndConsumeCredits).not.toHaveBeenCalled()
  })
})
