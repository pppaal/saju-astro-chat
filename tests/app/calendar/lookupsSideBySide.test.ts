/**
 * 캘린더 속도(2026-12) — 달력 한 장이 기다리는 네트워크 왕복을 지킨다.
 *
 * 함수(서울)에서 Redis 까지 한 번이 약 0.18초라, 조회를 줄 세우면 그대로 첫 글자가 늦는다.
 *  - 다시 온 사람: IP 한도(Redis)와 저장된 달(DB)을 나란히 — 줄지어 기다리는 왕복은 하나.
 *  - 예시 달: 저장된 행이 있으면 한도의 답을 기다리지 않고, 계산도 하지 않는다.
 *  - 한도의 뜻은 그대로: 같은 키 · 같은 횟수 · 거절이면 계산하지 않는다.
 *  - 저장한 달은 다음 방문에서 다시 찾는다: 나란히 읽는 쪽과 쓰는 쪽이 같은 키 · 같은 모양을 쓴다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))
vi.mock('next/server', async (orig) => ({
  ...(await orig<typeof import('next/server')>()),
  after: vi.fn(),
}))
const reqHeaders = vi.fn(async () => new Headers({ 'x-forwarded-for': '203.0.113.9' }))
vi.mock('next/headers', () => ({
  headers: () => reqHeaders(),
  cookies: async () => ({ get: () => undefined }),
}))

/** 조회마다 시작 순서를 적고, 테스트가 풀어 줄 때까지 답하지 않는다. */
const events: string[] = []
let releaseLimit: (v: { allowed: boolean }) => void = () => {}
const rateLimit = vi.fn(
  (_key: string, _opts: unknown) =>
    new Promise<{ allowed: boolean }>((resolve) => {
      events.push('limit:ask')
      releaseLimit = resolve
    })
)
vi.mock('@/lib/cache/redis-rate-limit', async (orig) => ({
  ...(await orig<typeof import('@/lib/cache/redis-rate-limit')>()),
  rateLimit: (key: string, opts: unknown) => rateLimit(key, opts),
}))

const findRow = vi.fn(async (_arg: unknown): Promise<unknown> => null)
const saveRow = vi.fn(async (_arg: unknown): Promise<unknown> => undefined)
vi.mock('@/lib/db/prisma', () => {
  const calendarBuildCache = {
    findUnique: (arg: unknown) => {
      events.push('db:ask')
      return findRow(arg)
    },
    upsert: (arg: unknown) => saveRow(arg),
    deleteMany: vi.fn(async () => undefined),
  }
  const client = {
    calendarBuildCache,
    natalContextCache: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(async () => undefined),
    },
  }
  return { prisma: client, default: client }
})

const buildCalendar = vi.fn()
vi.mock('@/lib/calendar-engine', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  buildCalendar: (...a: unknown[]) => {
    events.push('build')
    return buildCalendar(...a)
  },
}))

import {
  loadPlainCalendar,
  plainRowKey,
  __resetSampleMemoForTests,
} from '@/app/calendar/plainMonthServer'
import { overrideBirth, parseBirthOverride } from '@/app/calendar/loadTierData'
import { loadSampleCalendarModel } from '@/app/calendar/preview/sampleModel'
import { getOrBuildDerivedRow } from '@/lib/calendar-engine/persistence'
import type { PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'

const NOW = new Date('2026-12-23T17:00:00Z')
const VIEWER = { cookieZone: null, headerZone: 'America/New_York', basisCookie: null }
const OVERRIDE = parseBirthOverride({
  date: '1990-07-04',
  time: '09:15',
  lat: '40.7128',
  lng: '-74.006',
  tz: 'America/New_York',
  gender: 'female',
  place: 'New York',
})!
const savedMonth = (ym: string) => ({ ym, days: [] }) as unknown as PlainMonth
/** 밀린 마이크로태스크 · 동적 import 를 모두 흘려보낸다. */
const settle = () => new Promise((r) => setTimeout(r, 30))

const prevSha = process.env.VERCEL_GIT_COMMIT_SHA
beforeEach(() => {
  vi.clearAllMocks()
  events.length = 0
  __resetSampleMemoForTests()
  findRow.mockReset().mockResolvedValue(null)
  saveRow.mockReset().mockResolvedValue(undefined)
  process.env.VERCEL_GIT_COMMIT_SHA = 'abc1234'
})
afterEach(() => {
  if (prevSha === undefined) delete process.env.VERCEL_GIT_COMMIT_SHA
  else process.env.VERCEL_GIT_COMMIT_SHA = prevSha
})

describe('a returning person (birthday in the link)', () => {
  it('reads the saved month while the rate limit is still being asked, and only once', async () => {
    findRow.mockResolvedValue({ data: savedMonth('2026-12') })
    const page = loadPlainCalendar(OVERRIDE, NOW, { viewer: VIEWER })
    await settle()
    // 둘 다 이미 떠 있다 — DB 가 Redis 뒤에 줄 서지 않는다.
    expect([...events].sort()).toEqual(['db:ask', 'limit:ask'])
    releaseLimit({ allowed: true })
    const r = await page
    expect(r.kind).toBe('ok')
    // 왕복은 둘뿐이고(한도 1 · 행 1), 계산은 없다.
    expect(events).toHaveLength(2)
  })

  // 읽는 쪽과 쓰는 쪽이 어긋나면 오류는 없고, 다시 온 사람마다 한 달을 새로 계산하게 된다.
  it('finds the month that the last visit saved, in whatever form rows are stored', async () => {
    const rows = new Map<string, unknown>()
    const at = (arg: unknown) => JSON.stringify((arg as { where: unknown }).where)
    saveRow.mockImplementation(async (arg) =>
      rows.set(at(arg), (arg as { create: unknown }).create)
    )
    findRow.mockImplementation(async (arg) => rows.get(at(arg)) ?? null)
    const month = savedMonth('2026-12')
    await getOrBuildDerivedRow(
      overrideBirth(OVERRIDE),
      plainRowKey('2026-12', 'en', 'abc1234'),
      async () => month,
      { now: NOW }
    )
    expect(rows.size).toBe(1)

    const page = loadPlainCalendar(OVERRIDE, NOW, { viewer: VIEWER })
    await settle()
    releaseLimit({ allowed: true })
    const r = await page
    expect(r.kind === 'ok' && r.model.months).toEqual([month])
    expect(events).not.toContain('build')
  })

  it('a refused visitor gets no calendar and nothing is calculated', async () => {
    findRow.mockResolvedValue({ data: savedMonth('2026-12') })
    const page = loadPlainCalendar(OVERRIDE, NOW, { viewer: VIEWER })
    await settle()
    releaseLimit({ allowed: false })
    expect(await page).toEqual({ kind: 'rate-limited', lang: 'en' })
    await settle()
    expect(events).not.toContain('build')
  })

  it('a new person is not calculated before the rate limit has answered', async () => {
    buildCalendar.mockRejectedValue(new Error('stop here'))
    const page = loadPlainCalendar(OVERRIDE, NOW, { viewer: VIEWER })
    page.catch(() => undefined)
    await settle()
    expect(events).not.toContain('build')
    releaseLimit({ allowed: true })
    await expect(page).rejects.toThrow('stop here')
    expect(events).toContain('build')
  })

  it('lets the page go out before it starts to calculate', async () => {
    buildCalendar.mockRejectedValue(new Error('stop here'))
    let pageIsOut: () => void = () => {}
    const page = loadPlainCalendar(OVERRIDE, NOW, {
      viewer: VIEWER,
      beforeBuild: () => new Promise((resolve) => (pageIsOut = resolve)),
    })
    page.catch(() => undefined)
    await settle()
    releaseLimit({ allowed: true })
    await settle()
    expect(events).not.toContain('build')
    pageIsOut()
    await expect(page).rejects.toThrow('stop here')
    expect(events).toContain('build')
  })

  it('a failed database read is not an error page: the month is built instead', async () => {
    findRow.mockRejectedValueOnce(new Error('db down'))
    buildCalendar.mockRejectedValue(new Error('stop here'))
    const page = loadPlainCalendar(OVERRIDE, NOW, { viewer: VIEWER })
    page.catch(() => undefined)
    await settle()
    releaseLimit({ allowed: true })
    await expect(page).rejects.toThrow('stop here')
  })
})

describe('the example month (same for everyone in a zone)', () => {
  it('comes from the shared saved row without waiting for the limit, and is never recalculated', async () => {
    findRow.mockResolvedValue({ data: savedMonth('2026-12') })
    // 한도는 끝까지 답하지 않는다 — 그래도 예시는 나온다.
    const model = await loadSampleCalendarModel('en', NOW)
    expect(model.months[0].ym).toBe('2026-12')
    expect(events).not.toContain('build')
    // 두 번째 방문자는 이 인스턴스가 기억한 달을 쓴다 — 왕복 0.
    events.length = 0
    await loadSampleCalendarModel('en', NOW)
    expect(events).toEqual([])
  })
})
