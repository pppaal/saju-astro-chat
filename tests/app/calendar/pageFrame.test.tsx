/**
 * /calendar 의 첫 바이트 — 달력(계산 · DB · Redis)을 기다리지 않고 틀을 먼저 보낸다(캘린더 속도).
 * 생일도 로그인도 없는 사람은 틀 없이 바로 처음 화면이다(달력 틀 → 폼으로 바뀌는 깜빡임이 없게).
 */
import { Suspense, type ReactElement } from 'react'
import { existsSync, readFileSync } from 'node:fs'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/i18n/server', () => ({ detectServerLocale: async () => 'en' }))
vi.mock('@/components/seo/SEO', () => ({ getServerLocale: async () => 'en' }))
let cookieJar: Record<string, string> = {}
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-vercel-ip-timezone': 'America/Los_Angeles' }),
  cookies: async () => ({
    get: (k: string) => (cookieJar[k] ? { value: cookieJar[k] } : undefined),
  }),
}))
const session = vi.fn(async (): Promise<unknown> => null)
vi.mock('@/lib/auth/session', () => ({ getServerSession: () => session(), auth: () => session() }))
// 어떤 네트워크도 답하지 않는다 — 페이지가 이걸 기다리면 테스트가 끝나지 않는다.
const { never } = vi.hoisted(() => ({ never: () => new Promise<never>(() => {}) }))
vi.mock('@/lib/cache/redis-rate-limit', async (orig) => ({
  ...(await orig<typeof import('@/lib/cache/redis-rate-limit')>()),
  rateLimit: never,
}))
vi.mock('@/lib/db/prisma', () => {
  const table = { findUnique: never }
  const prisma = { user: table, natalContextCache: table, calendarBuildCache: table }
  return { prisma, default: prisma }
})

import DestinypalPage from '@/app/calendar/page'
import CalendarFrame, { type CalendarFrameProps } from '@/components/calendar/fortune/CalendarFrame'

const LINK = {
  date: '1990-07-04',
  time: '09:15',
  lat: '40.7128',
  lng: '-74.006',
  tz: 'America/New_York',
  gender: 'female',
  place: 'New York',
}
const open = async (sp: Record<string, string>) =>
  (await DestinypalPage({ searchParams: Promise.resolve(sp) })) as ReactElement<{
    fallback?: ReactElement<CalendarFrameProps>
  }>

beforeEach(() => {
  cookieJar = {}
  session.mockResolvedValue(null)
  // 뉴욕 1월 1일 새벽 = 로스앤젤레스 12월 31일 밤.
  vi.useFakeTimers({ now: new Date('2027-01-01T06:30:00Z'), toFake: ['Date'] })
})
afterEach(() => vi.useRealTimers())

describe('/calendar first bytes', () => {
  it('a link with a birthday gets the frame at once: chart line and today where the viewer is', async () => {
    const page = await open(LINK)
    expect(page.type).toBe(Suspense)
    expect(page.props.fallback?.type).toBe(CalendarFrame)
    expect(page.props.fallback?.props).toEqual({
      locale: 'en',
      todayIso: '2026-12-31',
      who: 'Jul 4, 1990 · 9:15 AM · New York',
      timeUnknown: false,
    })
  })

  it('counts the day at the birthplace when the viewer chose that clock', async () => {
    cookieJar = { dp_basis: 'birth' }
    const page = await open(LINK)
    expect(page.props.fallback?.props.todayIso).toBe('2027-01-01')
  })

  it('a signed-in person gets the frame before the birthday is read from the database', async () => {
    session.mockResolvedValue({ user: { id: 'u1' } })
    const page = await open({})
    expect(page.props.fallback?.type).toBe(CalendarFrame)
    expect(page.props.fallback?.props).toEqual({ locale: 'en', todayIso: '2026-12-31' })
    // 태어난 곳 시계를 골랐으면 그 존을 아직 모른다 — 날짜를 짐작하지 않는다.
    cookieJar = { dp_basis: 'birth' }
    expect((await open({})).props.fallback?.props.todayIso).toBeNull()
  })

  it('a first visitor with no birthday sees no calendar frame', async () => {
    const page = await open({})
    expect(page.type).not.toBe(Suspense)
    expect(page.props.fallback).toBeUndefined()
    // loading.tsx 가 있으면 Next 가 이 화면도 달력 틀 뒤에 숨겼다가 바꾼다.
    expect(existsSync('src/app/calendar/loading.tsx')).toBe(false)
    expect(existsSync('src/app/calendar/preview/loading.tsx')).toBe(true)
  })
})

describe('/calendar fonts', () => {
  it('waits for no stylesheet from another server', () => {
    const css = readFileSync('src/app/calendar/calendarFonts.css', 'utf8')
    expect(css).not.toMatch(/url\(['"]?https?:/)
    expect(css.match(/font-display: swap/g)).toHaveLength(css.match(/@font-face/g)!.length)
    const layout = readFileSync('src/app/calendar/layout.tsx', 'utf8')
    // 쉬운 달력 갈래가 CDN link 보다 먼저 돌아간다.
    expect(layout.indexOf('if (calendarV2Enabled()) return')).toBeGreaterThan(-1)
    expect(layout.indexOf('if (calendarV2Enabled()) return')).toBeLessThan(
      layout.indexOf('<link rel="preconnect"')
    )
  })
})
