// /api/admin/sales with the real middleware; the four files behind it are replaced. MADE-UP numbers.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type { MonthRow, RunOutcome } from '@/lib/sales/types'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 29,
    reset: Date.now() + 60000,
    limit: 30,
    headers: new Headers(),
  }),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/sales/report', () => ({ loadSalesReport: vi.fn() }))
vi.mock('@/lib/sales/run', () => ({ runSales: vi.fn() }))
vi.mock('@/lib/social/reach/numbers', () => ({ readReach: vi.fn() }))
vi.mock('@/lib/sales/store', () => ({
  readMonths: vi.fn(),
  readSales: vi.fn(),
  setStopped: vi.fn(),
  undoChange: vi.fn(),
}))

import { GET, POST } from '@/app/api/admin/sales/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { csrfGuard } from '@/lib/security/csrf'
import { loadSalesReport } from '@/lib/sales/report'
import { runSales } from '@/lib/sales/run'
import { readMonths, readSales, setStopped, undoChange } from '@/lib/sales/store'
import { readReach } from '@/lib/social/reach/numbers'
import { report, storeAway, view } from '../../../admin/salesView.fixture'
import { madeUpMonth } from '../../../../lib/sales/madeUpMonth'

const ADMIN = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }
const BY = { email: 'admin@example.com', userId: 'admin-1' }

function req(body?: unknown): NextRequest {
  return new NextRequest('http://localhost:3000/api/admin/sales', {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'vitest-admin' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
}
const get = () => GET(req(), undefined as never)
const post = (body: unknown) => POST(req(body), undefined as never)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getServerSession).mockResolvedValue(ADMIN as never)
  vi.mocked(isAdminUser).mockResolvedValue(true)
  vi.mocked(csrfGuard).mockReturnValue(null)
  const { report: counted, reach, months, yearOnSale: _onSale, ...store } = view()
  vi.mocked(loadSalesReport).mockResolvedValue(counted)
  vi.mocked(readReach).mockResolvedValue(reach)
  vi.mocked(readSales).mockResolvedValue(store)
  vi.mocked(readMonths).mockResolvedValue(months)
  vi.mocked(setStopped).mockResolvedValue(true)
  vi.mocked(undoChange).mockResolvedValue('done')
  vi.mocked(runSales).mockResolvedValue('thought')
})

describe('who may use it', () => {
  it.each([
    ['nobody signed in', null, false],
    ['a member who is no admin', ADMIN, false],
  ])('%s: neither reads nor presses', async (_name, session, admin) => {
    vi.mocked(getServerSession).mockResolvedValue(session as never)
    vi.mocked(isAdminUser).mockResolvedValue(admin)
    expect([401, 403]).toContain((await get()).status)
    expect([401, 403]).toContain((await post({ action: 'analyze' })).status)
    expect(loadSalesReport).not.toHaveBeenCalled()
    expect(runSales).not.toHaveBeenCalled()
  })

  it('a POST from another site is refused', async () => {
    // The middleware leaves this check out while it runs in a test.
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VITEST', '')
    vi.mocked(csrfGuard).mockReturnValue(new Response(null, { status: 403 }) as never)
    const res = await post({ action: 'stop' })
    vi.unstubAllEnvs()
    expect(res.status).toBe(403)
    expect(setStopped).not.toHaveBeenCalled()
  })
})

describe('GET', () => {
  it('gives the numbers and what is kept, counted for the same moment', async () => {
    const res = await get()
    expect(res.status).toBe(200)
    expect((await res.json()).data).toEqual(view())
    expect(vi.mocked(loadSalesReport).mock.calls[0]).toEqual(vi.mocked(readSales).mock.calls[0])
  })

  it('says whether the report on 2027 can be bought', async () => {
    expect((await (await get()).json()).data.yearOnSale).toBe(true)
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    expect((await (await get()).json()).data.yearOnSale).toBe(false)
    vi.unstubAllEnvs()
  })

  it('the months that were looked at come along, also when they cannot be read', async () => {
    for (const months of [[madeUpMonth()], 'unread'] as const) {
      vi.mocked(readMonths).mockResolvedValue(months as MonthRow[] | 'unread')
      expect((await (await get()).json()).data.months).toEqual(months)
    }
  })

  it('still gives the numbers of the site when the numbers of Instagram and Threads cannot be read', async () => {
    vi.mocked(readReach).mockRejectedValue(new Error('away'))
    const res = await get()
    expect(res.status).toBe(200)
    expect((await res.json()).data).toEqual({ ...view(), reach: null })
  })

  it('still gives the numbers when the store does not answer', async () => {
    vi.mocked(readSales).mockResolvedValue({ mode: 'no_store', state: null, spentUsd: null })
    vi.mocked(readMonths).mockResolvedValue('unread')
    const res = await get()
    expect(res.status).toBe(200)
    expect((await res.json()).data).toEqual(storeAway())
  })
})

describe('POST', () => {
  it.each([
    ['stop', true],
    ['start', false],
  ])('%s carries who pressed and answers without counting again', async (action, stopped) => {
    const res = await post({ action })
    expect(res.status).toBe(200)
    const { report: _counted, reach: _seen, months: _looked, yearOnSale: _, ...store } = view()
    expect((await res.json()).data).toEqual(JSON.parse(JSON.stringify(store)))
    expect(loadSalesReport).not.toHaveBeenCalled()
    expect(readReach).not.toHaveBeenCalled()
    expect(setStopped).toHaveBeenCalledWith(stopped, BY, expect.any(Date))
  })

  it('stop that could not be saved is not called done', async () => {
    vi.mocked(setStopped).mockResolvedValue(false)
    const res = await post({ action: 'stop' })
    expect(res.status).toBe(503)
    expect((await res.json()).error.message).toBe('not_saved')
  })

  it('undo passes the id on', async () => {
    expect((await post({ action: 'undo', id: 'c2' })).status).toBe(200)
    expect(undoChange).toHaveBeenCalledWith('c2', BY, expect.any(Date))
    expect(loadSalesReport).not.toHaveBeenCalled()
  })

  it.each([
    ['moved_on', 400, 'moved_on'],
    ['not_found', 404, 'not_found'],
    ['no_store', 503, 'not_saved'],
  ] as const)('undo answered with %s', async (answer, status, message) => {
    vi.mocked(undoChange).mockResolvedValue(answer)
    const res = await post({ action: 'undo', id: 'c2' })
    expect(res.status).toBe(status)
    expect((await res.json()).error.message).toBe(message)
  })

  it('analyze runs as asked for, with an end before the function is cut off, and counts again', async () => {
    const res = await post({ action: 'analyze' })
    expect(res.status).toBe(200)
    expect((await res.json()).data.report).toEqual(report())
    expect(runSales).toHaveBeenCalledWith(expect.any(Date), {
      asked: true,
      deadlineMs: expect.any(Number),
    })
    const [at, options] = vi.mocked(runSales).mock.calls[0]
    expect(Number(options?.deadlineMs) - Number(at)).toBe(240_000)
  })

  it.each(['thought', 'looked', 'unread', 'no_money', 'ai_failed'] as RunOutcome[])(
    'analyze that ended with %s answers with the view',
    async (outcome) => {
      vi.mocked(runSales).mockResolvedValue(outcome)
      expect((await post({ action: 'analyze' })).status).toBe(200)
    }
  )

  it.each([
    ['locked', 400, 'locked'],
    ['stopped', 400, 'stopped'],
    ['off', 400, 'off'],
    ['no_store', 503, 'not_saved'],
  ] as const)('analyze refused with %s', async (outcome, status, message) => {
    vi.mocked(runSales).mockResolvedValue(outcome)
    const res = await post({ action: 'analyze' })
    expect(res.status).toBe(status)
    expect((await res.json()).error.message).toBe(message)
  })

  it.each([
    ['not json'],
    [{}],
    [{ action: 'pay' }],
    [{ action: 'undo' }],
    [{ action: 'undo', id: '' }],
  ])('refuses %j and does nothing', async (body) => {
    const res = await post(body)
    expect(res.status).toBe(422)
    expect((await res.json()).error.message).toBe('invalid_payload')
    expect(setStopped).not.toHaveBeenCalled()
    expect(undoChange).not.toHaveBeenCalled()
    expect(runSales).not.toHaveBeenCalled()
  })
})
