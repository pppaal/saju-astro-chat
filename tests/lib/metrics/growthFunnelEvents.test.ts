/**
 * 성장 계획 #3 — 무료 달력 · 2027 미리보기 퍼널 이벤트가 클라 타입 · 서버 allowlist · 어드민 표에
 * 모두 있고, 서버가 받아 같은 규칙(이벤트 이름 + 익명 해시만)으로 저장한다.
 * 한 번만 보내는 '보임' 류는 같은 화면 key 에서 두 번 보내지 않는다 — 같은 탭의 전체 이동 뒤에도.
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
  'calendar.year_click',
  'year.calendar_click',
  'home_new.view',
  'home_new.calendar',
  'home_new.door_ask',
  'home_new.door_tarot',
  'home_new.door_year',
  'home_new.door_pair',
  'home_new.more',
  'home_back.view',
  'home_back.calendar',
  'home_back.door_ask',
  'home_back.door_tarot',
  'home_back.door_year',
  'home_back.door_pair',
  'home_back.more',
  'home_back.not_you',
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

  it('a full navigation in the same tab (example → Make mine → /calendar) does not count the form again', async () => {
    trackFunnelOnce('calendar.form_view', '/calendar')
    // <a href> 전체 이동 = 모듈을 새로 읽는다(메모리 기록이 사라진다). 탭 기록(sessionStorage)은 남는다.
    vi.resetModules()
    const fresh = await import('@/lib/metrics/funnelOnce')
    fresh.trackFunnelOnce('calendar.form_view', '/calendar')
    expect(trackFunnel.mock.calls).toEqual([['calendar.form_view']])
    // 그 탭에서 낸 결과는 따로 한 번.
    fresh.trackFunnelOnce('calendar.shown', '/calendar?date=1992-03-14')
    expect(trackFunnel.mock.calls).toEqual([['calendar.form_view'], ['calendar.shown']])
  })

  it('the tab record keeps only short hashes, never the birth query', () => {
    trackFunnelOnce('calendar.shown', '/calendar?date=1992-03-14&time=08=30&lat=30.2672')
    const raw = window.sessionStorage.getItem('dp-funnel-once') ?? ''
    expect(raw).not.toBe('')
    for (const v of ['1992-03-14', '30.2672', 'calendar', 'date']) expect(raw).not.toContain(v)
  })

  it('blocked storage falls back to this page only (still once here, never throws)', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    try {
      expect(() => trackFunnelOnce('year.preview_view', '/2027')).not.toThrow()
      trackFunnelOnce('year.preview_view', '/2027')
      expect(trackFunnel).toHaveBeenCalledTimes(1)
    } finally {
      get.mockRestore()
      set.mockRestore()
    }
  })
})

describe('currentViewKey', () => {
  it('a result keeps only the birth fields; a form is its path (utm, vtz, lang, name do not split a view)', async () => {
    const { currentViewKey } = await import('@/lib/metrics/funnelOnce')
    const birth =
      'date=1992-03-14&time=08%3A30&tu=0&lat=30.2672&lng=-97.7431&tz=America%2FChicago&gender=female'
    window.history.replaceState(null, '', `/2027?lang=en&${birth}&vtz=America%2FChicago`)
    const a = currentViewKey()
    window.history.replaceState(null, '', `/2027?${birth}&vtz=America%2FNew_York&name=Ann`)
    expect(currentViewKey()).toBe(a)
    window.history.replaceState(null, '', '/calendar?utm_source=threads&utm_medium=social')
    expect(currentViewKey()).toBe('/calendar')
    window.history.replaceState(null, '', '/calendar')
    expect(currentViewKey()).toBe('/calendar')
    window.history.replaceState(null, '', '/')
  })
})
