/**
 * 궁합 상담사(유료) — 출생시각을 모르는 사람이 있어도 LLM 페이로드에 사주 블록이 실린다.
 *
 * 재감사 CS-1: 시간 미상이면 compatSajuFacts 가 시주를 빼고 3기둥(삼주)을 넘기는데,
 * formatSajuSynastry 가드가 4기둥을 요구해 블록이 통째로 '' 였다. 그래서 시간 모르는
 * 커플은 일간·십성·합충형·대운·용신 cross 가 하나도 없는 컨텍스트로 과금됐다.
 * 결정 9(OD-5): 시간 미상 → 년·월·일 삼주 분석, 시주는 어디에도 없음.
 *
 * 이 테스트는 사주 엔진·포매터를 *실제로* 돌린다(포매터 스텁 없음). 결제·멱등·스트림만
 * 막아 라우트가 streamClaudeAsSSE 까지 가게 하고, 그 인자(cachedUserContext)를 검사한다.
 * 차감/환불 코드는 건드리지 않는다.
 *
 * 입력 쌍(재감사 repro와 동일): A = 1990-05-15 08:30 New York 여 → 庚午 辛巳 庚辰 (+시주),
 * B = 1988-11-02 London 남 → 戊辰 壬戌 辛酉. 일간 庚=Metal ↔ 辛=Metal, 서로 겁재.
 */
import '../../../../helpers/rulesForm'
import { describe, it, expect, beforeEach, vi } from 'vitest'

// 로케일 스위치를 켠 상태(KO_ENABLED=true)로 돈다 — 이 파일은 한국어 서빙 경로를 검증하므로
// 재활성화 회귀 테스트로 남긴다(owner decision 20). 영어 전용 기본 동작은 tests/i18n/enOnly.*.test.ts · tests/proxy.enOnly.test.ts.
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})
import { NextRequest, NextResponse } from 'next/server'

vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: vi.fn(),
  createAuthenticatedGuard: vi.fn(() => ({
    requireAuth: true,
    rateLimit: { limit: 30, windowSeconds: 60 },
    credits: { type: 'compatibility', amount: 1 },
  })),
  extractLocale: vi.fn(() => 'en'),
  apiSuccess: vi.fn((data: unknown) => ({ data })),
  apiError: vi.fn((code: string, message?: string) => ({ error: { code, message } })),
  ErrorCodes: {
    BAD_REQUEST: 'BAD_REQUEST',
    UNAUTHORIZED: 'UNAUTHORIZED',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
  },
}))

const { mockConsumeCredits, mockClaim, mockRelease, mockCacheGet, mockCacheSet } = vi.hoisted(
  () => ({
    mockConsumeCredits: vi.fn(),
    mockClaim: vi.fn(),
    mockRelease: vi.fn(),
    mockCacheGet: vi.fn(),
    mockCacheSet: vi.fn(),
  })
)
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: (...a: unknown[]) => mockCacheGet(...a),
  cacheSet: (...a: unknown[]) => mockCacheSet(...a),
  // 운명상담사 컨텍스트 캐시(ensureCounselorContext — 세운 비교용)가 읽는 TTL.
  CACHE_TTL: { NATAL_CHART: 60, CALENDAR_DATA: 60 },
}))
vi.mock('@/lib/credits/creditService', () => ({
  consumeCredits: (...a: unknown[]) => mockConsumeCredits(...a),
}))
vi.mock('@/lib/credits/creditRefund', () => ({
  refundCredits: vi.fn().mockResolvedValue({ success: true }),
}))
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: vi.fn(() => ({
    keyFor: vi.fn(() => 'test-idem-key'),
    claim: (...a: unknown[]) => mockClaim(...a),
    release: (...a: unknown[]) => mockRelease(...a),
  })),
  idemContentTag: (t: string) => `tag:${t.length}`,
}))
vi.mock('@/lib/user/displayName', () => ({
  getUserDisplayName: vi.fn().mockResolvedValue(null),
}))
vi.mock('@/lib/api/errorHandler', () => ({
  createErrorResponse: vi.fn((opts: { code: string; message?: string }) =>
    NextResponse.json({ error: opts.code, message: opts.message }, { status: 400 })
  ),
  ErrorCodes: {
    BAD_REQUEST: 'BAD_REQUEST',
    UNAUTHORIZED: 'UNAUTHORIZED',
    PAYMENT_REQUIRED: 'PAYMENT_REQUIRED',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
  },
}))
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/streaming', () => ({ createFallbackSSEStream: vi.fn() }))
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: vi.fn() }))

import { POST } from '@/app/api/compatibility/counselor/route'
import { initializeApiContext } from '@/lib/api/middleware'
import { streamClaudeAsSSE } from '@/lib/llm/claudeSSE'
import { collectCompatSajuFacts } from '@/lib/compatibility/compatSajuFacts'
import { currentSeun } from '@/lib/compatibility/sajuSynastryData'
import { counselorDayAnchor } from '@/lib/destiny/counselorContext'
import { ensureCounselorContext } from '@/lib/destiny/counselorContextCache'
import { buildCompatCounselorContext } from '@/lib/compatibility/compatCounselorContext'
import { buildPersonSeed } from '@/app/api/compatibility/counselor/routeSupport'
import { compatibilityCounselorRequestSchema } from '@/lib/api/zodValidation'
import { resolveCounselorSources } from '@/lib/destiny/counselorRequest'

const ANN = {
  name: 'Ann',
  date: '1990-05-15',
  time: '08:30',
  gender: 'female',
  timeZone: 'America/New_York',
  latitude: 40.7,
  longitude: -74.0,
}
const BOB_NO_TIME = {
  name: 'Bob',
  date: '1988-11-02',
  gender: 'male',
  timeZone: 'Europe/London',
  latitude: 51.5,
  longitude: -0.13,
  timeUnknown: true,
  relation: 'partner',
}

function request(
  persons: unknown[],
  lang: 'en' | 'ko',
  extra: Record<string, unknown> = {}
): NextRequest {
  return new NextRequest('http://localhost/api/compatibility/counselor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      persons,
      lang,
      sources: { saju: true, astro: false },
      messages: [{ role: 'user', content: 'How is our compatibility?' }],
      ...extra,
    }),
  })
}

async function payloadFor(
  persons: unknown[],
  lang: 'en' | 'ko',
  extra: Record<string, unknown> = {}
): Promise<string> {
  const res = await POST(request(persons, lang, extra))
  expect(res.headers.get('Content-Type')).toBe('text/event-stream')
  expect(streamClaudeAsSSE).toHaveBeenCalledTimes(1)
  const arg = vi.mocked(streamClaudeAsSSE).mock.calls[0][0] as { cachedUserContext?: string }
  return arg.cachedUserContext ?? ''
}

/** 사주 시너스트리 블록 — 헤더부터 다음 빈 블록 경계 전까지(점성은 sources 로 꺼 둠). */
function sajuBlock(ctx: string, header: string): string {
  const at = ctx.indexOf(header)
  return at < 0 ? '' : ctx.slice(at)
}

describe('compat counselor route — saju block reaches the LLM when a birth time is unknown (CS-1)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConsumeCredits.mockResolvedValue({ success: true, remaining: 99 })
    mockClaim.mockResolvedValue(true)
    mockRelease.mockResolvedValue(undefined)
    mockCacheGet.mockResolvedValue(null)
    mockCacheSet.mockResolvedValue(true)
    vi.mocked(initializeApiContext).mockResolvedValue({
      context: {
        userId: 'user-123',
        session: { user: { id: 'user-123' } },
        ip: '127.0.0.1',
        locale: 'en',
        isAuthenticated: true,
        isPremium: true,
      },
      error: undefined,
    } as never)
    vi.mocked(streamClaudeAsSSE).mockResolvedValue(
      new Response('data: {"content":"ok","done":false}\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      }) as never
    )
  })

  it('EN, B time unknown: the 삼주 synastry block is in the payload, with no hour pillar for B', async () => {
    const ctx = await payloadFor([ANN, BOB_NO_TIME], 'en')
    expect(ctx).toContain('[Meta] B: timeUnknown=true')
    const block = sajuBlock(ctx, '== Synastry ==')
    expect(block.length).toBeGreaterThan(500)
    // 일간 cross — 庚=Metal ↔ 辛=Metal, 서로 겁재.
    expect(block).toContain('day-master 庚=Metal')
    expect(block).toContain('day-master 辛=Metal')
    expect(block).toContain('Rob Wealth')
    // 년·월·일 3×3 지지 관계 — A 일지 辰 ↔ B 년지 辰 자형, ↔ B 월지 戌 충.
    expect(block).toContain('A day-branch 辰 ↔ B year-branch 辰')
    expect(block).toContain('A day-branch 辰 ↔ B month-branch 戌')
    // B 의 시주는 어디에도 없다(정오 앵커 날조 금지). A 는 시각을 알아 시주가 남는다.
    expect(block).not.toMatch(/B hour-(stem|branch)/)
    expect(block).not.toMatch(/B·Bob [^\n]*hour-pillar/)
    expect(block).toMatch(/A hour-(stem|branch)/)
    // 기둥은 year/month/day/hour 로 쓴다 — 한 글자 약자(Y-/M-/D-/H-)는 없다.
    expect(block).not.toMatch(/\b[YMDH]-(stem|branch|pillar)\b/)
  })

  it('EN, both times unknown: the block is non-empty and carries no hour pillar at all', async () => {
    const annNoTime = { ...ANN, time: undefined, timeUnknown: true }
    const ctx = await payloadFor([annNoTime, BOB_NO_TIME], 'en')
    const block = sajuBlock(ctx, '== Synastry ==')
    expect(block.length).toBeGreaterThan(500)
    expect(block).toContain('day-master 庚=Metal')
    expect(block).not.toMatch(/\bhour-(stem|branch|pillar)\b/)
  })

  it('EN, a stale time string with timeUnknown=true still yields the 삼주 block (noon anchor, no hour)', async () => {
    const bobStale = { ...BOB_NO_TIME, time: '03:00' }
    const ctx = await payloadFor([ANN, bobStale], 'en')
    const block = sajuBlock(ctx, '== Synastry ==')
    expect(block.length).toBeGreaterThan(500)
    expect(block).not.toMatch(/B hour-(stem|branch)/)
  })

  it('KO, B time unknown: the Korean synastry block is in the payload', async () => {
    const ctx = await payloadFor([ANN, BOB_NO_TIME], 'ko')
    const block = sajuBlock(ctx, '== 시너스트리')
    expect(block.length).toBeGreaterThan(300)
    expect(block).toContain('일간')
    expect(block).toContain('겁재')
    // B 시주 cross 없음 — KO 라벨은 'B 시지' / 'B 시천간'.
    expect(block).not.toMatch(/B 시(지|천간)/)
  })

  it('control: both times known still sends the full block (B hour pillar present)', async () => {
    const bobKnown = { ...BOB_NO_TIME, time: '09:10', timeUnknown: false }
    const ctx = await payloadFor([ANN, bobKnown], 'en')
    const block = sajuBlock(ctx, '== Synastry ==')
    expect(block.length).toBeGreaterThan(500)
    expect(block).toMatch(/B hour-(stem|branch)|B·Bob [^\n]*hour-/)
  })
})

describe('compat counselor route — 요청 경계 now 주입 (현재 대운·세운, G13)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConsumeCredits.mockResolvedValue({ success: true, remaining: 99 })
    mockClaim.mockResolvedValue(true)
    mockRelease.mockResolvedValue(undefined)
    mockCacheGet.mockResolvedValue(null)
    mockCacheSet.mockResolvedValue(true)
    vi.mocked(initializeApiContext).mockResolvedValue({
      context: {
        userId: 'user-123',
        session: { user: { id: 'user-123' } },
        ip: '127.0.0.1',
        locale: 'en',
        isAuthenticated: true,
        isPremium: true,
      },
      error: undefined,
    } as never)
    vi.mocked(streamClaudeAsSSE).mockResolvedValue(
      new Response('data: {"content":"ok","done":false}\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      }) as never
    )
  })

  const BOB = { ...BOB_NO_TIME, time: '09:10', timeUnknown: false }
  const seeds = () =>
    [
      {
        birthDate: ANN.date,
        birthTime: ANN.time,
        timeUnknown: false,
        gender: 'female' as const,
        timezone: ANN.timeZone,
        longitude: ANN.longitude,
      },
      {
        birthDate: BOB.date,
        birthTime: BOB.time,
        timeUnknown: false,
        gender: 'male' as const,
        timezone: BOB.timeZone,
        longitude: BOB.longitude,
      },
    ] as const

  /** 순간 iso 의 tz 민용 날짜(Intl — 엔진 코드 밖). */
  const civilDayIn = (iso: string, tz: string) => {
    const [y, m, d] = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .format(new Date(iso))
      .split('-')
      .map(Number)
    return { year: y, month: m, day: d }
  }

  /**
   * 고정한 '지금'에서 라우트가 낸 == Timing == 의 대운 줄·세운 줄 = 같은 날짜 규칙으로 엔진을
   * 직접 돌린 값. 보는 사람 tz 가 없으면 '오늘' D 는 A 의 출생 tz(뉴욕) 날짜, 세운은 D·그 시계,
   * 대운은 각자 출생 tz 의 D 정오(운명상담사와 같은 규칙, 오너 결정 17). LEAN+ C2/C3: 옛
   * 'current daeun:' 줄과 '(this year: …)' 세운 cross 는 Timing 블록으로 대체됐다. 바뀌는 날은 정밀
   * 날짜('from around …')이고, 칸은 정수 나이가 정한다 — 정밀 날짜가 아직이면 둘을 함께 적는다.
   */
  async function expectLinesAt(iso: string) {
    const pinned = new Date(iso)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(pinned)
    try {
      vi.mocked(streamClaudeAsSSE).mockClear()
      const ctx = await payloadFor([ANN, BOB], 'en')
      const [a, b] = seeds()
      const day = civilDayIn(iso, ANN.timeZone)
      const facts = collectCompatSajuFacts(a, b, {
        a: counselorDayAnchor(day, ANN.timeZone),
        b: counselorDayAnchor(day, BOB.timeZone),
      })
      const dA = facts.a.currentDaeun!
      const dB = facts.b.currentDaeun!
      expect(dA, 'A 현재 대운').toBeTruthy()
      expect(dB, 'B 현재 대운').toBeTruthy()
      const from =
        'from (?:around \\d{4}-\\d{2}-\\d{2}|\\d{4}-\\d{2}-\\d{2} \\(exact turn around [^)]+\\))'
      expect(ctx).toMatch(
        new RegExp(
          `^daeun: A ${dA.age}~${dA.age! + 9} ${dA.stem}${dA.branch} ${from} · next \\S\\S from around \\d{4}-\\d{2}-\\d{2} \\| B ${dB.age}~${dB.age! + 9} ${dB.stem}${dB.branch} from `,
          'm'
        )
      )
      const seun = currentSeun(day, ANN.timeZone)
      expect(ctx).toMatch(
        new RegExp(
          `^annual ${seun.year} ${seun.stem}${seun.branch} from \\d{4}-\\d{2}-\\d{2} · next `,
          'm'
        )
      )
      expect(ctx).not.toMatch(/current daeun:|this year's annual|\(this year:/)
      return { dA, dB, seun, ctx }
    } finally {
      vi.useRealTimers()
    }
  }

  it('2026-11-19: 세운 2026 丙午, 대운은 그날 만 나이의 칸', async () => {
    const r = await expectLinesAt('2026-11-19T03:00:00Z')
    expect(`${r.seun.year} ${r.seun.stem}${r.seun.branch}`).toBe('2026 丙午')
  })

  it('2041-06-01: 세운 2041 辛酉, 15년 뒤라 두 사람 모두 다음 대운 칸으로 넘어간다', async () => {
    const before = collectCompatSajuFacts(...seeds(), new Date('2026-11-19T03:00:00Z'))
    const r = await expectLinesAt('2041-06-01T03:00:00Z')
    expect(`${r.seun.year} ${r.seun.stem}${r.seun.branch}`).toBe('2041 辛酉')
    expect(r.dA.age).toBeGreaterThan(before.a.currentDaeun!.age!)
    expect(r.dB.age).toBeGreaterThan(before.b.currentDaeun!.age!)
  })

  it('[만 나이]도 같은 now — 2026-11-19 에 Ann(1990-05-15) 36, Bob(1988-11-02) 38', async () => {
    const r = await expectLinesAt('2026-11-19T03:00:00Z')
    expect(r.ctx).toContain('A (Ann): 1990-05-15 08:30 (age 36)')
    expect(r.ctx).toMatch(/B \(Bob\): 1988-11-02 09:10 \(age 38\)/)
  })
})

describe('立春 날 세운 — 궁합은 보는 사람 시계, 운명상담사는 출생 tz 시계(한 시계), 머리줄이 기준을 밝힌다 (오너 결정 17, G14)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConsumeCredits.mockResolvedValue({ success: true, remaining: 99 })
    mockClaim.mockResolvedValue(true)
    mockRelease.mockResolvedValue(undefined)
    mockCacheGet.mockResolvedValue(null)
    mockCacheSet.mockResolvedValue(true)
    vi.mocked(initializeApiContext).mockResolvedValue({
      context: {
        userId: 'user-123',
        session: { user: { id: 'user-123' } },
        ip: '127.0.0.1',
        locale: 'en',
        isAuthenticated: true,
        isPremium: true,
      },
      error: undefined,
    } as never)
    vi.mocked(streamClaudeAsSSE).mockResolvedValue(
      new Response('data: {"content":"ok","done":false}\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      }) as never
    )
  })

  const BOB = { ...BOB_NO_TIME, time: '09:10', timeUnknown: false }

  /**
   * 같은 '지금'·같은 보는 사람 tz 로 두 상담사를 돌린다 — 궁합 상담사는 라우트 페이로드의
   * == Timing == "annual" 줄, 운명상담사는 ensureCounselorContext(A 의 출생 · 같은 userTimezone)
   * daily 의 "Annual" 줄.
   */
  async function bothAt(iso: string, viewerTz: string) {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(iso))
    try {
      vi.mocked(streamClaudeAsSSE).mockClear()
      const ctx = await payloadFor([ANN, BOB], 'en', { userTimezone: viewerTz })
      const m = /^annual (\d+) (\S\S) from /m.exec(ctx)
      const compat = m ? `${m[1]} ${m[2]}` : null
      const { dailyContext } = await ensureCounselorContext(
        {
          birthDate: ANN.date,
          birthTime: ANN.time,
          gender: ANN.gender,
          timezone: ANN.timeZone,
          latitude: ANN.latitude,
          longitude: ANN.longitude,
          userTimezone: viewerTz,
        },
        'user-123',
        'en',
        { saju: true, astro: false }
      )
      const destiny = /^Annual (\d+ \S\S) /m.exec(dailyContext)?.[1] ?? null
      const compatClock = /^== Timing \(([^)]*)\) ==$/m.exec(ctx)?.[1] ?? null
      const destinyHeader = dailyContext.split('\n').find((l) => l.startsWith('# Today:')) ?? null
      return { compat, destiny, compatClock, destinyHeader }
    } finally {
      vi.useRealTimers()
    }
  }

  // 2026 立春 = 2026-02-03T20:02Z — 뉴욕(A 출생 tz) 현지 날짜로 2/3.
  it('서울에서 보는 2/4 01:00(立春 순간 전) — 둘 다 2026 丙午 (예전 궁합은 순간 비교로 乙巳)', async () => {
    const r = await bothAt('2026-02-03T16:00:00Z', 'Asia/Seoul')
    expect(r.destiny).toBe('2026 丙午')
    expect(r.compat).toBe(r.destiny)
  })

  it('LA 에서 보는 立春 당일 2/3 02:00(절입 시각 전) — 그날부터 새 세운, 둘 다 2026 丙午', async () => {
    const r = await bothAt('2026-02-03T10:00:00Z', 'America/Los_Angeles')
    expect(r.destiny).toBe('2026 丙午')
    expect(r.compat).toBe(r.destiny)
  })

  it('LA 에서 보는 전날 2/2 21:00 — 궁합(LA 2/2)은 아직 乙巳, 운명(출생 tz 뉴욕 2/3 = 立春 날)은 丙午; 각자 시계를 밝힌다', async () => {
    const r = await bothAt('2026-02-03T05:00:00Z', 'America/Los_Angeles')
    expect(r.compat).toBe('2025 乙巳')
    expect(r.compatClock).toBe('one clock: America/Los_Angeles; today 2026-02-02 Mon')
    // 운명상담사의 날짜 기준은 A 의 출생 tz 하나 — 같은 순간 뉴욕은 2/3(立春 날)이라 새 세운.
    expect(r.destiny).toBe('2026 丙午')
    expect(r.destinyHeader).toBe(
      "# Today: 2026-02-03 (dates: America/New_York) · viewer's local date: 2026-02-02 (America/Los_Angeles)"
    )
  })

  it('보는 사람 tz = 출생 tz(뉴욕) 면 두 상담사 세운이 같다 — 立春 전날 2/2 23:00 은 둘 다 乙巳', async () => {
    const r = await bothAt('2026-02-03T04:00:00Z', 'America/New_York')
    expect(r.destiny).toBe('2025 乙巳')
    expect(r.compat).toBe(r.destiny)
    expect(r.destinyHeader).toBe('# Today: 2026-02-02 (dates: America/New_York)')
  })
})

describe('compat counselor route — context comes from buildCompatCounselorContext (LEAN+ extraction)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConsumeCredits.mockResolvedValue({ success: true, remaining: 99 })
    mockClaim.mockResolvedValue(true)
    mockRelease.mockResolvedValue(undefined)
    mockCacheGet.mockResolvedValue(null)
    mockCacheSet.mockResolvedValue(true)
    vi.mocked(initializeApiContext).mockResolvedValue({
      context: {
        userId: 'user-123',
        session: { user: { id: 'user-123' } },
        ip: '127.0.0.1',
        locale: 'en',
        isAuthenticated: true,
        isPremium: true,
      },
      error: undefined,
    } as never)
    vi.mocked(streamClaudeAsSSE).mockResolvedValue(
      new Response('data: {"content":"ok","done":false}\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      }) as never
    )
  })

  // 라우트의 인라인 조립을 함수로 뺐다 — 라우트 페이로드는 같은 입력의 빌더 출력과 바이트 단위로
  // 같아야 하고, 날짜 의존 Timing 블록은 맨 끝(안정 prefix 뒤)에 붙는다.
  it.each(['en', 'ko'] as const)(
    '%s: route payload === builder output; Timing is last',
    async (lang) => {
      const pinned = new Date('2026-12-07T03:00:00Z')
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(pinned)
      try {
        const persons = [ANN, BOB_NO_TIME]
        const extra = { userTimezone: 'America/Los_Angeles' }
        const ctx = await payloadFor(persons, lang, extra)
        const parsed = compatibilityCounselorRequestSchema.parse({
          persons,
          lang,
          sources: { saju: true, astro: false },
          messages: [{ role: 'user', content: 'How is our compatibility?' }],
          ...extra,
        })
        const built = await buildCompatCounselorContext({
          persons: parsed.persons as never,
          seeds: [
            buildPersonSeed(parsed.persons[0] as Record<string, unknown>),
            buildPersonSeed(parsed.persons[1] as Record<string, unknown>),
          ] as never,
          viewerTz: 'America/Los_Angeles',
          now: pinned,
          lang,
          sources: resolveCounselorSources(parsed),
          withAstro: false,
        })
        expect(ctx).toBe(built.cachedUserContext)
        expect(ctx.endsWith(`\n${built.timing}`)).toBe(true)
        expect(built.timing.split('\n')[0]).toBe(
          lang === 'en'
            ? '== Timing (one clock: America/Los_Angeles; today 2026-12-06 Sun) =='
            : '== 시기 (기준 시계 하나: America/Los_Angeles; 오늘 2026-12-06 일요일) =='
        )
        // 시간 미상 B — 참여자 줄은 00:00 이 아니라 'time unknown'.
        expect(ctx).toMatch(
          lang === 'en'
            ? /^B \(Bob\): 1988-11-02 time unknown/m
            : /^B \(Bob\): 1988-11-02 시간 미상/m
        )
      } finally {
        vi.useRealTimers()
      }
    }
  )
})

describe('compat counselor route — 출생 tz·도시 둘 다 없으면 422 (서울 기둥 금지, G13)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConsumeCredits.mockResolvedValue({ success: true, remaining: 99 })
    mockClaim.mockResolvedValue(true)
    vi.mocked(initializeApiContext).mockResolvedValue({
      context: { userId: 'user-123', locale: 'en', isAuthenticated: true },
      error: undefined,
    } as never)
  })

  it('B 에 timeZone·좌표가 없으면 422 + 영어 메시지, 차감·LLM 호출 없음', async () => {
    const bobNoPlace = { name: 'Bob', date: '1988-11-02', time: '09:10', gender: 'male' }
    const res = await POST(request([ANN, bobNoPlace], 'en'))
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.error).toBe('validation_failed')
    expect(body.details).toEqual([
      {
        path: 'persons.1.timeZone',
        message: 'Birth timezone or birth city (latitude/longitude) is required',
      },
    ])
    expect(mockConsumeCredits).not.toHaveBeenCalled()
    expect(streamClaudeAsSSE).not.toHaveBeenCalled()
  })

  it('tz 가 없어도 도시 좌표가 있으면 그 도시 tz 로 계산한다(422 아님)', async () => {
    vi.mocked(streamClaudeAsSSE).mockResolvedValue(
      new Response('data: {"content":"ok","done":false}\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      }) as never
    )
    const bobCityOnly = { ...BOB_NO_TIME, timeZone: undefined }
    const res = await POST(request([ANN, bobCityOnly], 'en'))
    expect(res.status).not.toBe(422)
    expect(res.headers.get('Content-Type')).toBe('text/event-stream')
  })
})

// H2 (live hotfix) — a turn that failed before the first token used to leave an empty assistant
// bubble on the client. It came back in every later request's history and the real schema
// (chatMessageSchema content min(1)) rejected the whole request with 400, so the compat counselor
// was dead for the rest of the session. Empty history turns are now dropped before validation.
describe('compat counselor route — an empty history turn no longer 400s the request (H2)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConsumeCredits.mockResolvedValue({ success: true, remaining: 99 })
    mockClaim.mockResolvedValue(true)
    mockRelease.mockResolvedValue(undefined)
    mockCacheGet.mockResolvedValue(null)
    mockCacheSet.mockResolvedValue(true)
    vi.mocked(initializeApiContext).mockResolvedValue({
      context: { userId: 'user-123', locale: 'en', isAuthenticated: true, isPremium: true },
      error: undefined,
    } as never)
    vi.mocked(streamClaudeAsSSE).mockResolvedValue(
      new Response('data: {"content":"ok","done":false}\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      }) as never
    )
  })

  it('[user, assistant "", user] → streams, and no empty turn reaches Claude', async () => {
    const res = await POST(
      request([ANN, BOB_NO_TIME], 'en', {
        messages: [
          { role: 'user', content: 'How is our compatibility?' },
          { role: 'assistant', content: '' },
          { role: 'user', content: 'Is 2027 a good year for us?' },
        ],
      })
    )
    expect(res.status).not.toBe(400)
    expect(res.headers.get('Content-Type')).toBe('text/event-stream')
    const arg = vi.mocked(streamClaudeAsSSE).mock.calls[0][0] as {
      priorTurns?: Array<{ role: string; content: string }>
      userPrompt: string
    }
    expect((arg.priorTurns ?? []).every((t) => t.content.trim() !== '')).toBe(true)
    expect(arg.userPrompt).toContain('Is 2027 a good year for us?')
  })

  it('schema: empty/whitespace history turns are dropped, an empty current question still fails', () => {
    const base = { persons: [ANN, BOB_NO_TIME] }
    const ok = compatibilityCounselorRequestSchema.safeParse({
      ...base,
      messages: [
        { role: 'user', content: 'q1' },
        { role: 'assistant', content: '   ' },
        { role: 'user', content: 'q2' },
      ],
    })
    expect(ok.success).toBe(true)
    expect(ok.success && ok.data.messages?.map((m) => m.content)).toEqual(['q1', 'q2'])

    const emptyLast = compatibilityCounselorRequestSchema.safeParse({
      ...base,
      messages: [
        { role: 'user', content: 'q1' },
        { role: 'user', content: '' },
      ],
    })
    expect(emptyLast.success).toBe(false)
  })
})

// H5 (live hotfix) — prior turns used to go through guardText(400): the counselor's own earlier
// answers came back to the model cut to 400 chars, with topic keywords rewritten to '[filtered]';
// the question was cut at 600. Prior turns now use the same sanitizePriorTurns path as the destiny
// counselor (8000 cap, tag-boundary sanitising, no keyword filter); the question cap is 2000.
describe('compat counselor route — prior turns and question reach Claude intact (H5)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConsumeCredits.mockResolvedValue({ success: true, remaining: 99 })
    mockClaim.mockResolvedValue(true)
    mockRelease.mockResolvedValue(undefined)
    mockCacheGet.mockResolvedValue(null)
    mockCacheSet.mockResolvedValue(true)
    vi.mocked(initializeApiContext).mockResolvedValue({
      context: { userId: 'user-123', locale: 'en', isAuthenticated: true, isPremium: true },
      error: undefined,
    } as never)
    vi.mocked(streamClaudeAsSSE).mockResolvedValue(
      new Response('data: {"content":"ok","done":false}\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      }) as never
    )
  })

  const longAnswer =
    'Your 2027 looks steadier for shared plans and big purchases like a house or an investment. '.repeat(
      14
    ) + 'END-OF-ANSWER'
  const longQuestion =
    'We keep arguing about where to live and how to split chores, and I want to understand the pattern. '.repeat(
      15
    ) + 'END-OF-QUESTION'

  async function sent() {
    await POST(
      request([ANN, BOB_NO_TIME], 'en', {
        messages: [
          { role: 'user', content: 'How is our compatibility?' },
          { role: 'assistant', content: longAnswer },
          { role: 'user', content: longQuestion },
        ],
      })
    )
    return vi.mocked(streamClaudeAsSSE).mock.calls[0][0] as {
      priorTurns: Array<{ role: string; content: string }>
      userPrompt: string
    }
  }

  it('an earlier counselor answer is replayed whole, not cut to 400 chars or [filtered]', async () => {
    expect(longAnswer.length).toBeGreaterThan(1200)
    const arg = await sent()
    const assistant = arg.priorTurns.find((t) => t.role === 'assistant')
    expect(assistant?.content).toBe(longAnswer)
    expect(assistant?.content).not.toContain('[filtered]')
  })

  // 창(최근 8개) 밖으로 밀려난 첫 답의 때도 이어 묻는 턴에 남는다 — 첫 턴에는 줄이 없다.
  it('dates the first answer gave stay with the follow-up, even past the replay window', async () => {
    const turns = Array.from({ length: 5 }, (_, i) => [
      { role: 'user', content: `Question ${i + 1}` },
      {
        role: 'assistant',
        content:
          i === 0
            ? 'Your good time is **March 5 to April 4, 2027**. Talk on Tuesday, December 29.'
            : 'You both like a slow start to the day.',
      },
    ]).flat()
    const last = { role: 'user', content: 'And who should start the talk?' }
    await POST(request([ANN, BOB_NO_TIME], 'en', { messages: [...turns, last] }))
    const arg = vi.mocked(streamClaudeAsSSE).mock.calls[0][0] as unknown as {
      priorTurns: Array<{ content: string }>
      userPrompt: string
    }
    expect(JSON.stringify(arg.priorTurns)).not.toContain('March 5')
    expect(arg.userPrompt).toMatch(
      /\[Dates you already gave\] [^\n]+\n- Your good time is March 5 to April 4, 2027\.\n- Talk on Tuesday, December 29\.\n\n/
    )
    vi.mocked(streamClaudeAsSSE).mockClear()
    await POST(request([ANN, BOB_NO_TIME], 'en', { messages: [last] }))
    const first = vi.mocked(streamClaudeAsSSE).mock.calls[0][0] as unknown as { userPrompt: string }
    expect(first.userPrompt).not.toContain('[Dates you already gave]')
  })

  it('a long question (>600 chars) reaches the prompt in full', async () => {
    expect(longQuestion.length).toBeGreaterThan(1000)
    const arg = await sent()
    expect(arg.userPrompt).toContain('END-OF-QUESTION')
  })
})

// H9 (live hotfix, separate commit) — compat refused "Should we get a mortgage together next
// year?" (keyword blocklist). Topic words no longer block; contact details / ID numbers are masked
// in the question and in replayed turns (the counselor's own answers keep their wording).
describe('compat counselor route — topic words no longer refuse the turn; personal data is masked (H9)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockConsumeCredits.mockResolvedValue({ success: true, remaining: 99 })
    mockClaim.mockResolvedValue(true)
    mockRelease.mockResolvedValue(undefined)
    mockCacheGet.mockResolvedValue(null)
    mockCacheSet.mockResolvedValue(true)
    vi.mocked(initializeApiContext).mockResolvedValue({
      context: { userId: 'user-123', locale: 'en', isAuthenticated: true, isPremium: true },
      error: undefined,
    } as never)
    vi.mocked(streamClaudeAsSSE).mockResolvedValue(
      new Response('data: {"content":"ok","done":false}\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      }) as never
    )
  })

  const sent = () =>
    vi.mocked(streamClaudeAsSSE).mock.calls[0][0] as {
      priorTurns: Array<{ role: string; content: string }>
      userPrompt: string
    }

  it('"Should we get a mortgage together next year?" reaches the counselor (was refused)', async () => {
    await POST(
      request([ANN, BOB_NO_TIME], 'en', {
        messages: [{ role: 'user', content: 'Should we get a mortgage together next year?' }],
      })
    )
    expect(streamClaudeAsSSE).toHaveBeenCalledTimes(1)
    expect(sent().userPrompt).toContain('Should we get a mortgage together next year?')
  })

  it('replayed answers keep topic words; emails and phone numbers are masked everywhere', async () => {
    await POST(
      request([ANN, BOB_NO_TIME], 'en', {
        messages: [
          { role: 'user', content: 'How do we handle stress? I am bob@example.invalid' },
          {
            role: 'assistant',
            content: 'Talk to a doctor if sleep stays bad. Mortgage talks go better in March.',
          },
          { role: 'user', content: 'Can Ann call me at +44 20 7946 0958 about it?' },
        ],
      })
    )
    const arg = sent()
    expect(arg.priorTurns[0].content).toBe('How do we handle stress? I am [email removed]')
    expect(arg.priorTurns[1].content).toBe(
      'Talk to a doctor if sleep stays bad. Mortgage talks go better in March.'
    )
    expect(arg.userPrompt).toContain('Can Ann call me at [phone removed] about it?')
  })

  // Review follow-up: these reached the Anthropic request body unmasked with the first redactor
  // (each was refused on main through its keyword).
  it('SSN with spaces, a spaced card number and an RRN with a space are masked; casino talk is answered', async () => {
    await POST(
      request([ANN, BOB_NO_TIME], 'en', {
        messages: [
          { role: 'user', content: 'my ssn is 123 45 6789 — is that a lucky number?' },
          { role: 'assistant', content: 'Numbers do not carry luck in the chart.' },
          {
            role: 'user',
            content:
              'Card 4111 1111 1111 1111, RRN 950310 1234567. Is tonight lucky for the casino?',
          },
        ],
        cvText: 'Contact: jane at example dot com, 82 10 1234 5678',
      })
    )
    const arg = sent()
    const body = JSON.stringify(arg)
    for (const leak of [
      '123 45 6789',
      '4111 1111 1111 1111',
      '950310 1234567',
      'jane at example',
      '1234 5678',
    ]) {
      expect(body).not.toContain(leak)
    }
    expect(arg.priorTurns[0].content).toBe('my ssn is [number removed] — is that a lucky number?')
    expect(arg.userPrompt).toContain(
      'Card [number removed], RRN [number removed]. Is tonight lucky for the casino?'
    )
  })

  it('a relationship note never reaches the system prompt unmasked', async () => {
    await POST(
      request(
        [ANN, { ...BOB_NO_TIME, relation: 'other', relationNote: 'ex, ssn 123-45-6789' }],
        'en'
      )
    )
    const arg = vi.mocked(streamClaudeAsSSE).mock.calls[0][0] as { systemPrompt: string }
    expect(JSON.stringify(vi.mocked(streamClaudeAsSSE).mock.calls[0][0])).not.toContain(
      '123-45-6789'
    )
    expect(arg.systemPrompt).not.toContain('123-45-6789')
  })
})
