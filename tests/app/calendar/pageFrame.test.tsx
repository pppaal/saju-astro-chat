/**
 * /calendar 의 첫 바이트 — 달력(계산 · DB · Redis)을 기다리지 않고 틀을 먼저 보낸다(캘린더 속도).
 * 생일도 로그인도 없는 사람은 틀 없이 바로 처음 화면이다(달력 틀 → 폼으로 바뀌는 깜빡임이 없게).
 */
import { Suspense, type ReactElement } from 'react'
import { existsSync, readFileSync } from 'node:fs'
import { render, screen } from '@testing-library/react'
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
const { never, findUnique } = vi.hoisted(() => {
  const never = () => new Promise<never>(() => {})
  return { never, findUnique: vi.fn(never) }
})
vi.mock('@/lib/cache/redis-rate-limit', async (orig) => ({
  ...(await orig<typeof import('@/lib/cache/redis-rate-limit')>()),
  rateLimit: never,
}))
vi.mock('@/lib/db/prisma', () => {
  const table = { findUnique }
  const prisma = { user: table, natalContextCache: table, calendarBuildCache: table }
  return { prisma, default: prisma }
})

import DestinypalPage from '@/app/calendar/page'
import Loading from '@/app/calendar/loading'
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
type Calendar = ReactElement<object, (props: object) => Promise<unknown>>
type Screen = ReactElement<{ fallback?: ReactElement<CalendarFrameProps>; children: Calendar }>
/** 틀을 먼저 보내는 화면은 [틀 → 달력, FirstScreenReady] 이고, 처음 화면은 하나다. */
const open = async (sp: Record<string, string>) => {
  const page = (await DestinypalPage({
    searchParams: Promise.resolve(sp),
  })) as ReactElement<{ children?: Screen[] }>
  return page.props.children?.[0] ?? (page as unknown as Screen)
}

beforeEach(() => {
  cookieJar = {}
  session.mockResolvedValue(null)
  // 뉴욕 1월 1일 새벽 = 로스앤젤레스 12월 31일 밤.
  vi.useFakeTimers({ now: new Date('2027-01-01T06:30:00Z'), toFake: ['Date'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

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
    expect(existsSync('src/app/calendar/preview/loading.tsx')).toBe(true)
  })

  it('a server that has just started sends the frame before it opens the database', async () => {
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', 'abc1234')
    const { type: PlainCalendar, props } = (await open(LINK)).props.children
    const drawOnce = async () => {
      const order: string[] = []
      findUnique.mockImplementation(() => (order.push('database'), never()))
      // 틀은 소켓까지 가는 데 프로세스의 차례를 몇 번 쓴다.
      setImmediate(() => order.push('frame'))
      void PlainCalendar(props)
      for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve))
      return order
    }
    expect(await drawOnce()).toEqual(['frame', 'database'])
    // 켜져 있는 서버에서는 양보할 것이 없다 — 저장된 달을 바로 읽는다.
    expect(await drawOnce()).toEqual(['database', 'frame'])
  })
})

describe('/calendar after a tap on a link', () => {
  // 주소로 바로 들어온 사람에게 이 화면이 나가지 않는 것은 firstScreen.test.tsx 가 지킨다.
  it('shows a waiting screen at once, while the server has not answered yet', () => {
    render(<Loading />)
    expect(screen.getByRole('status', { name: 'Loading' })).toBeVisible()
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
