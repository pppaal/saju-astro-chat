/**
 * 성장 계획 #3 — 무료 달력 · 2027 미리보기 퍼널 이벤트가 클라 타입 · 서버 allowlist · 어드민 표에
 * 모두 있고, 서버가 받아 같은 규칙(이벤트 이름 + 익명 해시만)으로 저장한다.
 * 한 번만 보내는 '보임' 류는 같은 화면 key 에서 두 번 보내지 않는다.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware: vi.fn((handler: (...a: unknown[]) => Promise<unknown>) => {
    return async (req: unknown, ...args: unknown[]) => {
      const context = { userId: null, ip: '127.0.0.1', locale: 'en', isAuthenticated: false }
      const result = (await handler(req, context, ...args)) as
        | Response
        | { data: unknown; status?: number }
      if (result instanceof Response) return result
      return NextResponse.json(
        { success: true, data: result.data },
        { status: result.status || 200 }
      )
    }
  }),
  createSimpleGuard: vi.fn((opts: object) => ({ ...opts })),
  apiSuccess: vi.fn((data: unknown, options?: { status?: number }) => ({
    data,
    status: options?.status,
  })),
}))
const recordCounter = vi.fn()
vi.mock('@/lib/metrics/index', () => ({
  recordCounter: (...a: unknown[]) => recordCounter(...a),
}))
const recordFunnelEvent = vi.fn(async (..._a: unknown[]) => true)
vi.mock('@/lib/db/prisma', () => ({ prisma: {} }))
vi.mock('@/lib/funnel/funnelEventStore', () => ({
  recordFunnelEvent: (...a: unknown[]) => recordFunnelEvent(...a),
}))
const trackFunnel = vi.fn()
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: (e: string) => trackFunnel(e) }))

const { POST } = await import('@/app/api/track/funnel/route')
const { GROWTH_FUNNEL_STEPS, GROWTH_FUNNEL_EVENTS } =
  await import('@/lib/metrics/growthFunnelSteps')
const { trackFunnelOnce, resetFunnelOnceForTests } = await import('@/lib/metrics/funnelOnce')

const NEW_EVENTS = [
  'calendar.form_view',
  'calendar.shown',
  'calendar.why_open',
  'calendar.share',
  'calendar.month_switch',
  'year.form_view',
  'year.preview_view',
  'year.unlock_click',
  'year.card_saved',
] as const

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8')

beforeEach(() => {
  vi.clearAllMocks()
  resetFunnelOnceForTests()
})

describe('growth funnel events — allowlists', () => {
  const client = read('src/lib/metrics/trackFunnel.ts')
  const clientUnion = client.slice(
    client.indexOf('export type FunnelEvent'),
    client.indexOf('export function')
  )
  const route = read('src/app/api/track/funnel/route.ts')
  const serverList = route.slice(route.indexOf('const FUNNEL_EVENTS'), route.indexOf('] as const'))

  for (const e of NEW_EVENTS) {
    it(`${e}: on the client type, the server allowlist and the admin steps table`, () => {
      expect(clientUnion).toContain(`'${e}'`)
      expect(serverList).toContain(`'${e}'`)
      expect(GROWTH_FUNNEL_EVENTS.has(e)).toBe(true)
    })
  }

  it('the admin steps table lists only allowlisted events, each once, with a label', () => {
    const events = GROWTH_FUNNEL_STEPS.map((s) => s.event)
    expect(new Set(events).size).toBe(events.length)
    for (const s of GROWTH_FUNNEL_STEPS) {
      expect(serverList).toContain(`'${s.event}'`)
      expect(s.label.trim().length).toBeGreaterThan(0)
    }
  })

  it('the server takes each new event and stores only the event name + anonymous hash', async () => {
    for (const e of NEW_EVENTS) {
      const res = await POST(
        new NextRequest('http://localhost:3000/api/track/funnel', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ event: e }),
        })
      )
      expect(res.status).toBe(200)
      expect(recordCounter).toHaveBeenCalledWith(`funnel.${e}`, 1)
    }
    expect(recordFunnelEvent).toHaveBeenCalledTimes(NEW_EVENTS.length)
    for (const call of recordFunnelEvent.mock.calls) {
      expect(Object.keys(call[1] as object).sort()).toEqual(['type', 'userId', 'visitorId'])
    }
  })

  it('the client beacon has no separate consent path: new events ride the same trackFunnel POST', () => {
    const once = read('src/lib/metrics/funnelOnce.ts')
    expect(once).toMatch(/from '\.\/trackFunnel'/)
    expect(once).not.toMatch(/fetch\(/)
    expect(once).not.toMatch(/localStorage|document\.cookie/)
  })
})

describe('trackFunnelOnce', () => {
  it('sends a view event once per view key', () => {
    trackFunnelOnce('calendar.shown', '/calendar?date=1992-03-14')
    trackFunnelOnce('calendar.shown', '/calendar?date=1992-03-14')
    expect(trackFunnel).toHaveBeenCalledTimes(1)
    expect(trackFunnel).toHaveBeenCalledWith('calendar.shown')
  })

  it('a new view key (another birth date) or another event sends again', () => {
    trackFunnelOnce('calendar.shown', '/calendar?date=1992-03-14')
    trackFunnelOnce('calendar.shown', '/calendar?date=1988-11-02')
    trackFunnelOnce('year.preview_view', '/calendar?date=1992-03-14')
    expect(trackFunnel.mock.calls.map((c) => c[0])).toEqual([
      'calendar.shown',
      'calendar.shown',
      'year.preview_view',
    ])
  })

  it('sends only the event name (the key stays in the tab)', () => {
    trackFunnelOnce('year.form_view', '/2027?date=1992-03-14&time=08:30')
    expect(trackFunnel.mock.calls[0]).toEqual(['year.form_view'])
  })
})
