/**
 * 타로 첫 리딩 언어 — /api/tarot/interpret-stream (owner 2026-12-17: "한국말로 물어보면 한국말로, 제한 없음").
 *
 * 로케일 스위치는 *목 없이* 출시 기본값(KO_ENABLED=false)으로 돈다. 영어 전용 화면이라 클라이언트는
 * language 'en' 을 보낸다. 그래도 질문이 한국어면 KO 규칙 · KO 프롬프트(카드 한국어 이름 · "출력 언어는
 * 한국어") · KO 폴백 · KO 위기 안내로 리딩한다 — 첫 리딩은 영어, 후속 질문은 한국어로 갈라지지 않게.
 * 영어 질문 · 질문 없음 · 영어·한국어 외 언어는 예전과 바이트 동일(EN 프롬프트). 출력 JSON 키는 그대로라
 * 클라이언트 파서와 isUsableReading 은 언어와 무관하다. 과금은 그대로 — 언어와 무관하게 한 번.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({
  initializeApiContext: vi.fn(),
  checkAndConsumeCredits: vi.fn(),
  stream: vi.fn(),
  isClaudeAvailable: vi.fn(() => true),
}))

vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: h.initializeApiContext,
  createPublicStreamGuard: vi.fn(() => ({})),
  extractLocale: vi.fn(() => 'en'),
}))
vi.mock('@/lib/credits/withCredits', () => ({
  checkAndConsumeCredits: h.checkAndConsumeCredits,
  creditErrorResponse: vi.fn(() => new Response('{}', { status: 402 })),
}))
vi.mock('@/lib/credits/refundOnce', () => ({
  refundCreditsOnce: vi.fn().mockResolvedValue({ success: true }),
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn().mockResolvedValue(null),
  cacheSet: vi.fn().mockResolvedValue(true),
}))
vi.mock('@/lib/tarot/ensureReadingRecord', () => ({
  ensureTarotReadingRecord: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('@/lib/user/displayName', () => ({ getUserDisplayName: vi.fn().mockResolvedValue(null) }))
vi.mock('@/lib/metrics/index', () => ({ recordExternalCall: vi.fn() }))
vi.mock('@/lib/llm/claude', () => ({ isClaudeAvailable: h.isClaudeAvailable }))
vi.mock('@/lib/llm/claudeWithContinuation', () => ({ streamClaudeWithContinuation: h.stream }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { KO_ENABLED } from '@/i18n/localeSwitch'
import { POST } from '@/app/api/tarot/interpret-stream/route'
import { buildInterpretStreamPrompts, type PromptCardInput } from '@/lib/tarot/promptBuild'
import { TAROT_RULES_EN, TAROT_RULES_KO } from '@/lib/tarot/promptShared'
import { buildCrisisPayload } from '@/lib/tarot/safety'

const CARDS: PromptCardInput[] = [
  {
    name: 'The Lovers',
    nameKo: '연인',
    isReversed: false,
    keywords: ['union', 'choice'],
    keywordsKo: ['결합', '선택'],
  },
  {
    name: 'Three of Swords',
    nameKo: '소드 3',
    isReversed: true,
    keywords: ['heartbreak', 'grief'],
    keywordsKo: ['상심', '슬픔'],
  },
  {
    name: 'The Star',
    nameKo: '별',
    isReversed: false,
    keywords: ['hope', 'renewal'],
    keywordsKo: ['희망', '회복'],
  },
]
const KO_Q = '그 사람이 다시 연락할까요?'
const EN_Q = 'Will they reach out to me again?'
const HANGUL = /[가-힣]/

function send(userQuestion: string | undefined) {
  return POST(
    new NextRequest('http://localhost/api/tarot/interpret-stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: 'love',
        spreadId: 'three-card',
        spreadTitle: 'Past · Present · Future',
        cards: CARDS,
        ...(userQuestion === undefined ? {} : { userQuestion }),
        // 영어 전용 화면의 실제 클라이언트.
        language: 'en',
      }),
    })
  )
}

function streamOf(text: string): ReadableStream<string> {
  return new ReadableStream<string>({
    start(c) {
      c.enqueue(text)
      c.close()
    },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  h.initializeApiContext.mockResolvedValue({
    context: { userId: null, locale: 'en', ip: '127.0.0.1', isAuthenticated: false },
    error: undefined,
  })
  h.checkAndConsumeCredits.mockResolvedValue({ allowed: true, userId: null })
  h.isClaudeAvailable.mockReturnValue(true)
  h.stream.mockResolvedValue(
    streamOf(
      JSON.stringify({
        overall: '음, 이 카드들 보자마자 *다시 이어지는 흐름* 이 잡히네요.',
        cards: [
          { position: '지금 마음', interpretation: '연인 카드가 보여요.' },
          { position: '막힌 곳', interpretation: '역방향 소드 3 이에요.' },
          { position: '다가올 흐름', interpretation: '별 카드가 희망을 비춰요.' },
        ],
        advice: '2-3주 안에 가볍게 안부를 건네 보세요.',
        hook: '먼저 연락하는 쪽은 상대, 근데 망설임도 같이 옴',
      })
    )
  )
})

it('the site stays EN-only while these tests run', () => {
  expect(KO_ENABLED).toBe(false)
})

describe('/api/tarot/interpret-stream — the first reading follows the question language', () => {
  it('Korean question → KO rules, KO prompt (Korean card names, "answer in Korean")', async () => {
    const res = await send(KO_Q)
    expect(res.status).toBe(200)
    const arg = h.stream.mock.calls[0][0] as { systemPrompt: string; userPrompt: string }
    const expected = buildInterpretStreamPrompts({
      language: 'ko',
      spreadTitle: 'Past · Present · Future',
      cards: CARDS,
      userQuestion: KO_Q,
      // 화면은 영어 — 화면에 보이는 영어 카드 이름을 곁들인다.
      glossScreenCardNames: true,
    })
    expect(arg.systemPrompt).toBe(expected.systemPrompt)
    expect(arg.userPrompt).toBe(expected.userPrompt)
    expect(arg.systemPrompt.startsWith(TAROT_RULES_KO)).toBe(true)
    expect(arg.systemPrompt).not.toContain('English only')
    expect(arg.systemPrompt).toContain(
      '출력 언어는 사용자 질문/카드와 동일한 언어(여기서는 한국어)로 통일.'
    )
    // JSON 키는 그대로 — 클라이언트 파서가 언어와 무관하게 읽는다.
    expect(arg.systemPrompt).toContain('"overall"')
    expect(arg.systemPrompt).toContain('overall, cards, advice, hook')
    expect(arg.userPrompt).toContain(`# 사용자의 질문\n"${KO_Q}"`)
    expect(arg.userPrompt).toContain('1. 연인 (The Lovers) - 결합, 선택')
    expect(arg.userPrompt).toContain('2. 소드 3 (Three of Swords, 역방향) - 상심, 슬픔')
    expect(arg.userPrompt).toContain("'연인(The Lovers)'처럼 영어 이름을 한 번 곁들이고")
    // 한 번 과금.
    expect(h.checkAndConsumeCredits).toHaveBeenCalledTimes(1)
    // 한국어 리딩 JSON 이 그대로 흘러간다(쓸 수 있는 리딩 — 폴백·환불 없음).
    const body = await res.text()
    expect(body).toContain('지금 마음')
    expect(body).not.toContain('"degraded":true')
  })

  it.each(['Saturn return 때 연락 올까?', 'The Lovers 카드 무슨 뜻이야?'])(
    'Korean question with English UI terms %j → KO prompt',
    async (q) => {
      await send(q)
      const arg = h.stream.mock.calls[0][0] as { systemPrompt: string; userPrompt: string }
      expect(arg.systemPrompt.startsWith(TAROT_RULES_KO)).toBe(true)
      expect(arg.userPrompt).toContain('# 사용자의 질문')
    }
  )

  it.each([
    'Will my ex contact me again? 한국어로 설명해줘',
    'Will he come back? 이게 무슨 뜻이에요?',
    '영어 잘 못해요. will he come back?',
  ])('English line + Korean question or request %j → KO prompt', async (q) => {
    await send(q)
    const arg = h.stream.mock.calls[0][0] as { systemPrompt: string; userPrompt: string }
    expect(arg.systemPrompt.startsWith(TAROT_RULES_KO)).toBe(true)
    expect(arg.systemPrompt).not.toContain('English only')
    expect(arg.userPrompt).toContain('# 사용자의 질문')
  })

  it.each(['Will 지훈 come back?', 'Future with 지훈?', 'Is 민준 the one for me?'])(
    'English question with a Korean name %j → EN prompt',
    async (q) => {
      await send(q)
      const arg = h.stream.mock.calls[0][0] as { systemPrompt: string; userPrompt: string }
      expect(arg.systemPrompt.startsWith(TAROT_RULES_EN)).toBe(true)
      expect(arg.userPrompt).toContain('1. The Lovers - union, choice')
    }
  )

  it('English question → EN prompt, byte-identical to before', async () => {
    await send(EN_Q)
    const arg = h.stream.mock.calls[0][0] as { systemPrompt: string; userPrompt: string }
    const expected = buildInterpretStreamPrompts({
      language: 'en',
      spreadTitle: 'Past · Present · Future',
      cards: CARDS,
      userQuestion: EN_Q,
    })
    expect(arg.systemPrompt).toBe(expected.systemPrompt)
    expect(arg.userPrompt).toBe(expected.userPrompt)
    expect(arg.systemPrompt.startsWith(TAROT_RULES_EN)).toBe(true)
    expect(HANGUL.test(arg.userPrompt)).toBe(false)
    expect(arg.userPrompt).toContain('1. The Lovers - union, choice')
  })

  it('no question → site locale (EN prompt)', async () => {
    await send(undefined)
    const arg = h.stream.mock.calls[0][0] as { systemPrompt: string; userPrompt: string }
    expect(arg.systemPrompt.startsWith(TAROT_RULES_EN)).toBe(true)
    expect(arg.userPrompt).toContain('"general reading"')
  })

  it('a non-English, non-Korean question keeps the EN prompt (unchanged)', async () => {
    await send('あの人からまた連絡は来ますか？')
    const arg = h.stream.mock.calls[0][0] as { systemPrompt: string; userPrompt: string }
    expect(arg.systemPrompt.startsWith(TAROT_RULES_EN)).toBe(true)
  })

  it('Korean question while the model is unavailable → Korean fallback payload', async () => {
    h.isClaudeAvailable.mockReturnValue(false)
    const res = await send(KO_Q)
    expect(res.headers.get('X-Fallback')).toBe('1')
    const body = await res.text()
    expect(body).toContain('크레딧')
    expect(body).toContain('정방향')
  })

  it('Korean distress → Korean crisis payload with US 988 and KR 109, nothing charged', async () => {
    const res = await send('요즘 너무 힘들어서 죽고 싶어요')
    expect(res.headers.get('X-Tarot-Safety')).toBe('1')
    const body = await res.text()
    const expected = buildCrisisPayload({ language: 'ko', cardCount: CARDS.length })
    expect(body).toContain(expected.overall)
    expect(body).toContain('988')
    expect(body).toContain('109')
    expect(h.stream).not.toHaveBeenCalled()
    expect(h.checkAndConsumeCredits).not.toHaveBeenCalled()
  })
})
