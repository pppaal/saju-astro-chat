/**
 * /2027 로더 — 계산 실패는 '정직한 실패 화면'(kind error)으로, 그리고 오류 로그로 남긴다(FX-07:
 * 예전엔 warn 이라 HTTP 200 + 콘솔 오류 없음으로 모니터링에 안 잡혔다). 출생 값은 로그에 싣지 않는다.
 *
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))
vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))
vi.mock('@/lib/cache/redis-rate-limit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: true, headers: new Headers() })),
}))
const sessionBirth = { current: { kind: 'anonymous' } as Record<string, unknown> }
vi.mock('@/app/calendar/loadTierData', async (orig) => {
  const actual = await orig<typeof import('@/app/calendar/loadTierData')>()
  return { ...actual, loadSessionBirth: vi.fn(async () => sessionBirth.current) }
})
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn(async () => null) }))
vi.mock('@/lib/destiny/yearReport/store', () => ({ listForOwner: vi.fn(async () => []) }))
const facts = { mode: 'throw' as 'throw' | 'degraded' }
vi.mock('@/lib/destiny/yearReport/facts', () => ({
  buildYearReportFacts: vi.fn(async () => {
    if (facts.mode === 'throw') throw new Error('swisseph unavailable')
    return { degraded: true }
  }),
}))
const log = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }))
vi.mock('@/lib/logger', () => ({ logger: log }))

const { loadYearTeaser } = await import('@/app/2027/loadYearTeaser')

const NOW = new Date('2027-01-20T17:00:00Z')
const Q = {
  date: '1990-05-15',
  time: '14:30',
  tu: '0',
  lat: '40.7128',
  lng: '-74.006',
  tz: 'America/New_York',
  gender: 'female',
  vtz: 'America/New_York',
}

beforeEach(() => {
  process.env.YEAR_REPORT_2027 = 'on'
  sessionBirth.current = { kind: 'anonymous' }
  log.error.mockReset()
  log.warn.mockReset()
})

describe('loadYearTeaser — calculation failures', () => {
  it('engine throws → error screen + an error-level log without birth values', async () => {
    facts.mode = 'throw'
    expect(await loadYearTeaser(Q, NOW)).toEqual({ kind: 'error', lang: 'en' })
    expect(log.error).toHaveBeenCalledWith('[year-teaser] engine failed', {
      err: 'swisseph unavailable',
    })
    expect(JSON.stringify(log.error.mock.calls)).not.toContain('1990-05-15')
  })

  it('astrology missing (degraded) → error screen + error-level log', async () => {
    facts.mode = 'degraded'
    expect(await loadYearTeaser(Q, NOW)).toEqual({ kind: 'error', lang: 'en' })
    expect(log.error).toHaveBeenCalledTimes(1)
  })

  it('a signed-in profile birth that fails says so (the edit form may load the account list)', async () => {
    facts.mode = 'throw'
    sessionBirth.current = {
      kind: 'ok',
      birth: {
        birthDate: '1990-05-15',
        birthTime: '14:30',
        gender: 'female',
        latitude: 40.7128,
        longitude: -74.006,
        timeZone: 'America/New_York',
      },
    }
    expect(await loadYearTeaser({ vtz: 'America/New_York' }, NOW)).toEqual({
      kind: 'error',
      lang: 'en',
      signedIn: true,
    })
  })
})
