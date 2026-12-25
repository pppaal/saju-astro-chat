/**
 * Tests for /api/tarot/daily — 오늘의 타로(하루 1장 무료 데일리).
 *
 * 커버:
 *  - GET: 캐시 있음 → ready:true + reading / 없음 → ready:false
 *  - POST: 기존 캐시 있음 → fresh:false / in-flight 락 → RATE_LIMITED /
 *          정상 생성 → fresh:true / LLM JSON 깨짐 → 폴백 메시지 /
 *          AI 가 답하지 않음 → 준비된 문장(저장하지 않음) / 게스트 vs 유저 식별
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

// withApiMiddleware 를 mock — 핸들러를 context 와 함께 호출하고 결과를
// HTTP 응답으로 매핑한다. public 라우트라 인증은 강제하지 않는다.
const STATUS_MAP: Record<string, number> = {
  BAD_REQUEST: 400,
  VALIDATION_ERROR: 422,
  RATE_LIMITED: 429,
  SERVICE_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
}

// 테스트가 context.userId / locale 을 제어할 수 있게 하는 가변 핸들 컨텍스트.
const ctxOverride: { userId: string | null; locale: string } = { userId: null, locale: 'ko' }

vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware: vi.fn((handler: any) => {
    return async (req: any, ...args: any[]) => {
      const context = {
        userId: ctxOverride.userId,
        session: ctxOverride.userId ? { user: { id: ctxOverride.userId } } : null,
        ip: '127.0.0.1',
        locale: ctxOverride.locale,
        isAuthenticated: Boolean(ctxOverride.userId),
        isPremium: false,
      }
      try {
        const result = await handler(req, context, ...args)
        if (result instanceof Response) return result
        if (result?.error) {
          const status = STATUS_MAP[result.error.code] || 500
          return NextResponse.json(
            { success: false, error: { ...result.error, status } },
            { status }
          )
        }
        return NextResponse.json(
          { success: true, data: result.data },
          { status: result.status || 200 }
        )
      } catch {
        return NextResponse.json(
          { success: false, error: { code: 'INTERNAL_ERROR', status: 500 } },
          { status: 500 }
        )
      }
    }
  }),
  createPublicStreamGuard: vi.fn((opts: any) => ({ ...opts })),
  createAuthenticatedGuard: vi.fn((opts: any) => ({ ...opts })),
  apiSuccess: vi.fn((data: any, options?: any) => ({ data, status: options?.status })),
  apiError: vi.fn((code: string, message?: string) => ({ error: { code, message } })),
  ErrorCodes: {
    SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
    RATE_LIMITED: 'RATE_LIMITED',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
    VALIDATION_ERROR: 'VALIDATION_ERROR',
  },
}))

// next/headers — 신규 게스트에게 dp_guest 쿠키를 발급하는 경로를 검증한다.
const cookieSet = vi.fn()
const cookieGet = vi.fn()
vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ set: cookieSet, get: cookieGet })),
}))

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn(),
  cacheSet: vi.fn().mockResolvedValue(true),
  // IP당 일일 LLM 카운터 — 기본 1(캡 12 이하)로 정상 생성 경로를 탄다.
  cacheIncr: vi.fn().mockResolvedValue(1),
}))

vi.mock('@/lib/llm/claude', () => ({
  callClaude: vi.fn(),
  extractJsonObject: vi.fn(),
  isClaudeAvailable: vi.fn().mockReturnValue(true),
}))

vi.mock('@/lib/metrics/index', () => ({
  recordCounter: vi.fn(),
}))

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

import { GET, POST, maxDuration } from '@/app/api/tarot/daily/route'
import { cacheGet, cacheSet, cacheIncr } from '@/lib/cache/redis-cache'
import { callClaude, extractJsonObject, isClaudeAvailable } from '@/lib/llm/claude'
import { recordCounter } from '@/lib/metrics/index'

function makeReq(headers: Record<string, string> = {}) {
  return new NextRequest('http://localhost:3000/api/tarot/daily', {
    method: 'POST',
    headers,
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  ctxOverride.userId = null
  ctxOverride.locale = 'ko'
  vi.mocked(isClaudeAvailable).mockReturnValue(true)
  vi.mocked(cacheSet).mockResolvedValue(true)
})

describe('GET /api/tarot/daily', () => {
  it('캐시에 오늘 리딩이 있으면 ready:true 와 reading 반환', async () => {
    const reading = { date: '2026-06-21', card: {}, hook: 'h', message: 'm' }
    vi.mocked(cacheGet).mockResolvedValueOnce(reading as any)

    const res = await GET(makeReq())
    const data = await res.json()

    expect(res.status).toBe(200)
    expect(data.data.ready).toBe(true)
    expect(data.data.reading).toEqual(reading)
  })

  it('캐시에 없으면 ready:false', async () => {
    vi.mocked(cacheGet).mockResolvedValueOnce(null)

    const res = await GET(makeReq())
    const data = await res.json()

    expect(res.status).toBe(200)
    expect(data.data.ready).toBe(false)
  })

  it('로그인 사용자는 u:{userId} 키로 조회', async () => {
    ctxOverride.userId = 'user_42'
    vi.mocked(cacheGet).mockResolvedValueOnce(null)

    await GET(makeReq())

    const key = vi.mocked(cacheGet).mock.calls[0][0] as string
    expect(key).toContain('u:user_42')
  })
})

describe('POST /api/tarot/daily', () => {
  it('오늘 이미 뽑았으면 그대로 (fresh:false), LLM 호출 안 함', async () => {
    const existing = { date: 'd', card: {}, hook: 'h', message: 'm' }
    vi.mocked(cacheGet).mockResolvedValueOnce(existing as any) // 결과 캐시

    const res = await POST(makeReq())
    const data = await res.json()

    expect(res.status).toBe(200)
    expect(data.data.fresh).toBe(false)
    expect(data.data.reading).toEqual(existing)
    expect(callClaude).not.toHaveBeenCalled()
  })

  it('in-flight 락이 잡혀있으면 RATE_LIMITED(daily_in_progress)', async () => {
    // 1) 결과 캐시 없음, 2) 마지막 카드 기록 없음, 3) 락 키 존재.
    vi.mocked(cacheGet)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('1' as any)

    const res = await POST(makeReq())
    const data = await res.json()

    expect(res.status).toBe(429)
    expect(data.error.code).toBe('RATE_LIMITED')
  })

  it('정상 생성: LLM JSON 을 파싱해 fresh:true 로 캐시 후 반환', async () => {
    vi.mocked(cacheGet)
      .mockResolvedValueOnce(null) // 결과 캐시 없음
      .mockResolvedValueOnce(null) // 락 없음
    vi.mocked(callClaude).mockResolvedValue({ text: '{"hook":"H","message":"M"}' } as any)
    vi.mocked(extractJsonObject).mockReturnValue({ hook: 'H', message: 'M' } as any)

    const res = await POST(makeReq())
    const data = await res.json()

    expect(res.status).toBe(200)
    expect(data.data.fresh).toBe(true)
    expect(data.data.reading.hook).toBe('H')
    expect(data.data.reading.message).toBe('M')
    // 결과 캐시 set + 락 set + 락 해제 → 최소 3회 cacheSet.
    expect(cacheSet).toHaveBeenCalled()
    expect(recordCounter).toHaveBeenCalledWith('tarot.daily.drawn', 1, { source: 'guest' })
  })

  it('IP 일일 LLM 캡 초과 시 Claude 호출 없이 결정적 카드+폴백 메시지 반환', async () => {
    // 헤더 로테이션 비용 증폭 방어: IP당 신규 LLM 생성이 캡(12)을 넘으면
    // callClaude 를 부르지 않고, drawDaily 카드 + 키워드 폴백으로만 응답한다.
    vi.mocked(cacheGet).mockResolvedValueOnce(null).mockResolvedValueOnce(null)
    vi.mocked(cacheIncr).mockResolvedValueOnce(13) // 캡 12 초과

    const res = await POST(makeReq())
    const data = await res.json()

    expect(res.status).toBe(200)
    expect(data.data.fresh).toBe(true)
    // Claude 는 호출되지 않는다.
    expect(callClaude).not.toHaveBeenCalled()
    // 카드는 결정적으로 나오고, 메시지는 폴백(비어있지 않음)이다.
    expect(data.data.reading.card).toBeDefined()
    expect(typeof data.data.reading.message).toBe('string')
    expect(data.data.reading.message.length).toBeGreaterThan(0)
    expect(data.data.reading.hook).toBe('')
    expect(recordCounter).toHaveBeenCalledWith('tarot.daily.llm_capped', 1, { source: 'guest' })
  })

  it('LLM 이 빈 message 를 주면 키워드 기반 폴백 메시지 사용', async () => {
    vi.mocked(cacheGet).mockResolvedValueOnce(null).mockResolvedValueOnce(null)
    vi.mocked(callClaude).mockResolvedValue({ text: 'garbage' } as any)
    vi.mocked(extractJsonObject).mockReturnValue(null) // 파싱 실패

    const res = await POST(makeReq())
    const data = await res.json()

    expect(res.status).toBe(200)
    expect(data.data.fresh).toBe(true)
    expect(typeof data.data.reading.message).toBe('string')
    expect(data.data.reading.message.length).toBeGreaterThan(0) // 폴백
  })

  it('로그인 사용자는 source:user 로 카운트', async () => {
    ctxOverride.userId = 'user_7'
    vi.mocked(cacheGet).mockResolvedValueOnce(null).mockResolvedValueOnce(null)
    vi.mocked(callClaude).mockResolvedValue({ text: '{}' } as any)
    vi.mocked(extractJsonObject).mockReturnValue({ hook: 'h', message: 'm' } as any)

    await POST(makeReq())

    expect(recordCounter).toHaveBeenCalledWith('tarot.daily.drawn', 1, { source: 'user' })
  })

  it('en locale 에서도 정상 생성', async () => {
    ctxOverride.locale = 'en'
    vi.mocked(cacheGet).mockResolvedValueOnce(null).mockResolvedValueOnce(null)
    vi.mocked(callClaude).mockResolvedValue({ text: '{}' } as any)
    vi.mocked(extractJsonObject).mockReturnValue({ hook: 'h', message: 'm' } as any)

    const res = await POST(makeReq())
    expect(res.status).toBe(200)
  })

  // AI 가 답하지 않아도 카드는 준비된 문장과 함께 나온다. 그 문장은 저장하지 않으므로, 다시 왔을 때
  // AI 가 돌아와 있으면 같은 카드로 제대로 쓴 글을 받는다.
  describe('AI 가 답하지 않는 날', () => {
    const store = new Map<string, unknown>()
    const PREPARED = /^Today carries the energy of .+\.$/

    const awake = () => {
      vi.mocked(isClaudeAvailable).mockReturnValue(true)
      vi.mocked(cacheIncr).mockResolvedValue(1)
      vi.mocked(callClaude).mockResolvedValue({ text: '{"hook":"H","message":"Written."}' } as any)
    }
    const visit = async () => {
      const res = await POST(makeReq())
      expect(res.status).toBe(200)
      return (await res.json()).data
    }

    beforeEach(() => {
      store.clear()
      ctxOverride.userId = 'u1'
      ctxOverride.locale = 'en'
      vi.mocked(cacheGet).mockImplementation(async (key: string) => (store.get(key) ?? null) as any)
      vi.mocked(cacheSet).mockImplementation(async (key: string, value: unknown) =>
        Boolean(store.set(key, value))
      )
      vi.mocked(extractJsonObject).mockImplementation((text: string) =>
        text.startsWith('{') ? JSON.parse(text) : null
      )
      awake()
    })
    afterEach(() => {
      vi.restoreAllMocks()
      vi.mocked(cacheGet).mockReset()
      vi.mocked(cacheIncr).mockResolvedValue(1)
    })

    it.each<[string, () => void]>([
      [
        '키가 없다',
        () => {
          vi.mocked(isClaudeAvailable).mockReturnValue(false)
          vi.mocked(callClaude).mockRejectedValue(new Error('no key'))
        },
      ],
      ['오류가 난다', () => vi.mocked(callClaude).mockRejectedValue(new Error('down'))],
      ['엉뚱한 답이 온다', () => vi.mocked(callClaude).mockResolvedValue({ text: '?' } as any)],
      ['하루 상한을 넘었다', () => vi.mocked(cacheIncr).mockResolvedValue(13)],
    ])('%s: 준비된 문장으로 주고, 다음 방문엔 제대로 쓴 글을 준다', async (_, asleep) => {
      asleep()
      const prepared = await visit()
      expect(prepared.reading.card.name).toBeTruthy()
      expect(prepared.reading.message).toMatch(PREPARED)
      expect((await (await GET(makeReq())).json()).data).toEqual({ ready: false })

      awake()
      const written = await visit()
      expect(written.reading).toEqual({ ...prepared.reading, hook: 'H', message: 'Written.' })
      expect(await visit()).toEqual({ reading: written.reading, fresh: false })
    })

    it('대답이 없어도 라우트의 제한 시간 전에 카드를 준다', async () => {
      const limit = new AbortController()
      const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal)
      vi.mocked(callClaude).mockImplementation(
        ({ abortSignal }) =>
          new Promise((_, reject) => {
            abortSignal?.addEventListener('abort', () => reject(new Error('too late')))
            // 제한이 없으면 끝없이 기다린다 — 테스트는 그 대신 여기서 멈춘다.
            if (!abortSignal) reject(new Error('no limit'))
          })
      )
      const answer = visit()
      await vi.waitFor(() => expect(callClaude).toHaveBeenCalled())
      expect(timeout).toHaveBeenCalledTimes(1)
      expect(timeout.mock.calls[0][0]).toBeLessThanOrEqual((maxDuration - 3) * 1000)
      limit.abort()
      expect((await answer).reading.message).toMatch(PREPARED)
    })

    it('하루 상한은 그대로다: 열두 번까지만 AI 에게 묻고, 카드는 늘 같다', async () => {
      let asked = 0
      vi.mocked(cacheIncr).mockImplementation(async () => ++asked)
      vi.mocked(callClaude).mockRejectedValue(new Error('down'))
      const cards = new Set<string>()
      for (let i = 0; i < 20; i++) cards.add(JSON.stringify((await visit()).reading))
      expect(callClaude).toHaveBeenCalledTimes(12)
      expect(cards.size).toBe(1)
    })
  })

  it('x-dp-guest 헤더가 유효하면 g:{id} 식별자 사용', async () => {
    // 결과 캐시 있음 → 즉시 반환(LLM 우회). 식별자만 검증.
    vi.mocked(cacheGet).mockResolvedValueOnce({
      date: 'd',
      card: {},
      hook: '',
      message: 'm',
    } as any)
    await POST(makeReq({ 'x-dp-guest': 'abcd1234efgh' }))

    // 결과 캐시 조회 키에 g:abcd1234efgh 가 들어갔는지 확인.
    const key = vi.mocked(cacheGet).mock.calls[0][0] as string
    expect(key).toContain('g:abcd1234efgh')
  })
})

describe('게스트 식별 — 지문 충돌 해소(쿠키 승격)', () => {
  const cached = { date: 'd', card: {}, hook: '', message: 'm' }

  it('헤더·쿠키가 모두 없으면 지문 id 로 조회하고 dp_guest 쿠키를 발급', async () => {
    vi.mocked(cacheGet).mockResolvedValueOnce(cached as any)

    await POST(makeReq({ 'x-forwarded-for': '9.9.9.9', 'user-agent': 'UA-X' }))

    const key = vi.mocked(cacheGet).mock.calls[0][0] as string
    expect(key).toContain('g:') // 지문 기반(캐시·1일1장 유지)
    // 신규 게스트 → 다음 요청부터 안정 식별되도록 브라우저 고유 쿠키 발급.
    expect(cookieSet).toHaveBeenCalledTimes(1)
    const [name, value, opts] = cookieSet.mock.calls[0]
    expect(name).toBe('dp_guest')
    expect(String(value)).toMatch(/^[A-Za-z0-9]{8,}$/)
    expect(opts).toMatchObject({ httpOnly: true, path: '/', sameSite: 'lax' })
  })

  it('dp_guest 쿠키가 유효하면 g:{cookie} 로 조회하고 쿠키를 재발급하지 않음', async () => {
    vi.mocked(cacheGet).mockResolvedValueOnce(cached as any)

    // 주의: Cookie 는 금지 헤더라 fetch/undici 가 생성 시 제거한다. 실제 요청과
    // 동일하게 req.cookies 로 직접 심는다.
    const req = makeReq()
    req.cookies.set('dp_guest', 'cookieguest01')
    await POST(req)

    const key = vi.mocked(cacheGet).mock.calls[0][0] as string
    expect(key).toContain('g:cookieguest01')
    expect(cookieSet).not.toHaveBeenCalled()
  })

  it('같은 지문(IP+UA)이라도 쿠키가 다르면 서로 다른 카드 id — 충돌 해소', async () => {
    vi.mocked(cacheGet).mockResolvedValue(cached as any)
    const sameFp = { 'x-forwarded-for': '1.2.3.4', 'user-agent': 'SameUA' }

    const reqA = makeReq(sameFp)
    reqA.cookies.set('dp_guest', 'guestaaaa1111')
    const reqB = makeReq(sameFp)
    reqB.cookies.set('dp_guest', 'guestbbbb2222')
    await POST(reqA)
    await POST(reqB)

    const keyA = vi.mocked(cacheGet).mock.calls[0][0] as string
    const keyB = vi.mocked(cacheGet).mock.calls[1][0] as string
    expect(keyA).toContain('g:guestaaaa1111')
    expect(keyB).toContain('g:guestbbbb2222')
    expect(keyA).not.toEqual(keyB)
    // 헤더·쿠키가 있으니 신규 쿠키 발급 없음.
    expect(cookieSet).not.toHaveBeenCalled()
  })
})

// 카드는 한국 자정이 아니라 *보는 사람의* 자정에 바뀐다 — 그래도 한 사람은 하루에 한 장.
describe('하루는 보는 사람의 시계로 센다', () => {
  const store = new Map<string, unknown>()
  const ttls = new Map<string, number>()

  beforeEach(() => {
    vi.useFakeTimers()
    store.clear()
    ttls.clear()
    ctxOverride.userId = 'u1'
    ctxOverride.locale = 'en'
    vi.mocked(cacheGet).mockImplementation(async (key: string) => (store.get(key) ?? null) as any)
    vi.mocked(cacheSet).mockImplementation(async (key: string, value: unknown, ttl?: number) => {
      store.set(key, value)
      ttls.set(key, ttl ?? 0)
      return true
    })
    vi.mocked(cacheIncr).mockResolvedValue(1)
    vi.mocked(callClaude).mockResolvedValue({ text: '{}' } as any)
    vi.mocked(extractJsonObject).mockReturnValue({ hook: 'h', message: 'm' } as any)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.mocked(cacheGet).mockReset()
  })

  const draw = async (at: string, headers: Record<string, string>) => {
    vi.setSystemTime(new Date(at))
    return (await (await POST(makeReq(headers))).json()).data
  }
  const NY = { 'x-dp-tz': 'America/New_York' }
  const SEOUL = { 'x-dp-tz': 'Asia/Seoul' }
  const KIRITIMATI = { 'x-dp-tz': 'Pacific/Kiritimati' } // UTC+14 — 가장 먼저 날이 바뀐다
  const PAGO = { 'x-dp-tz': 'Pacific/Pago_Pago' } // UTC-11

  it('뉴욕: 오전 10시(한국 자정)를 지나도 같은 카드, 뉴욕 자정에 새 카드', async () => {
    const at9am = await draw('2026-12-23T14:00:00Z', NY)
    const at11am = await draw('2026-12-23T16:00:00Z', NY)
    const at1159pm = await draw('2026-12-24T04:59:00Z', NY)
    const at1201am = await draw('2026-12-24T05:01:00Z', NY)

    expect(at9am.fresh).toBe(true)
    expect(at9am.reading.date).toBe('2026-12-23')
    expect(at11am).toEqual({ reading: at9am.reading, fresh: false })
    expect(at1159pm).toEqual({ reading: at9am.reading, fresh: false })
    expect(at1201am.fresh).toBe(true)
    expect(at1201am.reading.date).toBe('2026-12-24')
    expect(callClaude).toHaveBeenCalledTimes(2)
  })

  it('한국 방문자는 예전처럼 한국 자정에 바뀐다', async () => {
    expect((await draw('2026-12-23T14:59:00Z', SEOUL)).reading.date).toBe('2026-12-23')
    expect((await draw('2026-12-23T15:01:00Z', SEOUL)).reading.date).toBe('2026-12-24')
  })

  it('GET 도 같은 날짜로 찾는다', async () => {
    const drawn = await draw('2026-12-23T14:00:00Z', NY)
    vi.setSystemTime(new Date('2026-12-23T16:00:00Z'))
    const seen = (await (await GET(makeReq(NY))).json()).data
    expect(seen).toEqual({ ready: true, reading: drawn.reading })
    vi.setSystemTime(new Date('2026-12-24T05:01:00Z'))
    expect((await (await GET(makeReq(NY))).json()).data).toEqual({ ready: false })
  })

  it('존을 바꿔 보내도 하루 한 장 — 내일 카드도 어제 카드도 열리지 않는다', async () => {
    const first = await draw('2026-12-23T15:30:00Z', NY)
    for (const hop of [KIRITIMATI, SEOUL, PAGO, NY]) {
      const again = await draw('2026-12-23T16:00:00Z', hop)
      expect(again).toEqual({ reading: first.reading, fresh: false })
    }
    expect(callClaude).toHaveBeenCalledTimes(1)
  })

  it('일주일 내내 존을 바꿔 가며 물어도 날마다 한 장', async () => {
    const dates = new Set<string>()
    for (let h = 0; h < 7 * 24; h++) {
      const at = new Date(Date.UTC(2026, 11, 20, 5) + h * 3_600_000).toISOString()
      for (const zone of [NY, KIRITIMATI, PAGO, SEOUL]) {
        dates.add((await draw(at, zone)).reading.date)
      }
    }
    // 이레 동안 날짜선 끝에서 끝으로 옮겨 다녀도, 앞당겨지는 건 통틀어 하루뿐이다.
    expect(callClaude).toHaveBeenCalledTimes(dates.size)
    expect(dates.size).toBeLessThanOrEqual(8)
  })

  it('여행: 서울에서 뽑고 뉴욕으로 가면 같은 카드, 뉴욕의 다음 날짜에 새 카드', async () => {
    const seoul = await draw('2026-12-24T00:00:00Z', SEOUL) // 서울 24일 오전 9시
    const arrived = await draw('2026-12-24T01:00:00Z', NY) // 뉴욕 23일 오후 8시
    expect(seoul.reading.date).toBe('2026-12-24')
    expect(arrived).toEqual({ reading: seoul.reading, fresh: false })
    expect((await draw('2026-12-25T13:00:00Z', NY)).reading.date).toBe('2026-12-25')
  })

  it('여행: 준비된 문장만 받은 날에도 같은 카드, 이번엔 제대로 쓴 글', async () => {
    vi.mocked(extractJsonObject).mockReturnValueOnce(null)
    const seoul = await draw('2026-12-24T00:00:00Z', SEOUL)
    const arrived = await draw('2026-12-24T01:00:00Z', NY)
    expect(arrived.reading.date).toBe('2026-12-24')
    expect(arrived.reading.card).toEqual(seoul.reading.card)
    expect(arrived.reading.message).not.toBe(seoul.reading.message)
  })

  it('브라우저 존이 없으면 dp_tz 쿠키, 그다음 IP 존', async () => {
    vi.setSystemTime(new Date('2026-12-24T03:00:00Z')) // 뉴욕 23일 · 런던 24일
    const withCookie = makeReq({ 'x-vercel-ip-timezone': 'Europe/London' })
    withCookie.cookies.set('dp_tz', 'America/New_York')
    expect((await (await POST(withCookie)).json()).data.reading.date).toBe('2026-12-23')

    ctxOverride.userId = 'u2'
    const byIp = await draw('2026-12-24T03:00:00Z', { 'x-vercel-ip-timezone': 'Europe/London' })
    expect(byIp.reading.date).toBe('2026-12-24')
  })

  it('이상한 존은 버린다 — 캐시 키에 들어가지 않는다', async () => {
    const bads = ['Mars/Olympus', '+99:00', 'Etc/GMT+12', '2026-12-31', 'a'.repeat(200)]
    for (const [i, bad] of bads.entries()) {
      ctxOverride.userId = `visitor${i}`
      const { reading } = await draw('2026-12-23T16:00:00Z', { 'x-dp-tz': bad })
      expect(reading.date).toBe('2026-12-23')
    }
    expect(JSON.stringify([...store])).not.toMatch(/Mars|99:|GMT|aaaa|2026-12-31/)
  })

  it('카드는 그 날짜가 어디서나 끝날 때까지 남고, IP 상한은 존과 무관하게 센다', async () => {
    await draw('2026-12-23T16:00:00Z', NY)
    // 23일이 끝나는 마지막 시각(UTC-12 의 자정) = 24일 12:00 UTC → 20시간.
    expect(ttls.get('tarot:daily:v6:u:u1:2026-12-23')).toBe(20 * 3600)

    ctxOverride.userId = 'u2'
    await draw('2026-12-23T16:00:00Z', KIRITIMATI)
    ctxOverride.userId = 'u3'
    await draw('2026-12-23T16:00:00Z', PAGO)
    const capKeys = new Set(vi.mocked(cacheIncr).mock.calls.map((c) => c[0]))
    expect(capKeys.size).toBe(1)
  })
})
