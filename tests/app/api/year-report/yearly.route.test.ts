/**
 * POST /api/year-report with TWO_REPORTS on: the same money rules as in route.test.ts, for the report
 * that is written from tables. Nobody pays twice for the same birthday, and whatever breaks after the
 * charge gives the credits back once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type { YearlyReport } from '@/lib/destiny/twoReports/types'
import REPORT from '../../../fixtures/twoReports/year-single-and-with.json'
import { resetWorld, world, type Row } from './moneyWorld'

vi.mock('@/lib/auth/session', () => ({ getServerSession: async () => world.session }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/credits/creditService', async () => {
  const { credits } = await import('./moneyWorld')
  return { ...credits, consumeCredits: vi.fn(credits.consumeCredits) }
})
vi.mock('@/lib/credits/refundOnce', async () => (await import('./moneyWorld')).refunds)
vi.mock('@/lib/api/idempotency', async () => (await import('./moneyWorld')).idempotency)
vi.mock('@/lib/destiny/yearReport/store', async () => (await import('./moneyWorld')).store)

// The facts and the texts have their own tests; here they only succeed or fail.
const readFacts = vi.hoisted(() => vi.fn())
const writeReport = vi.hoisted(() => vi.fn())
vi.mock('@/app/2027/yearEasyDays', () => ({ yearEasyDays: () => async () => new Set() }))
vi.mock('@/lib/destiny/twoReports', async () => ({
  readYearWithCalendar: readFacts,
  buildYearlyReport: writeReport,
  ReportFactsError: (await import('@/lib/destiny/twoReports/facts/context')).ReportFactsError,
}))
// No model is asked, not even whether it is there.
const model = vi.hoisted(() => vi.fn())
vi.mock('@/lib/llm/claude', () => ({ isClaudeAvailable: model, callClaude: model }))
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: model }))

import { POST } from '@/app/api/year-report/route'
import { consumeCredits } from '@/lib/credits/creditService'
import { YEAR_REPORT_PRICE_CREDITS as PRICE } from '@/lib/destiny/yearReport/config'
import { parseYearReportContent } from '@/lib/destiny/yearReport/reportSchema'
import { settleStaleYearReports } from '@/lib/destiny/yearReport/service'
import { ReportFactsError } from '@/lib/destiny/twoReports/facts/context'

const FACTS = { facts: 'of one birth' }
const BIRTH = {
  birthDate: '1994-03-12',
  birthTime: '2:20 PM',
  birthTimeUnknown: false,
  gender: 'female',
  latitude: 41.8781,
  longitude: -87.6298,
  timezone: 'America/Chicago',
}
const OTHER = { ...BIRTH, birthDate: '1990-01-01' }
const THIRD = { ...BIRTH, birthDate: '1985-05-05' }
const START = PRICE * 4
const MINUTE = 60_000

async function buy(
  key: string | null = 'key-1',
  birth: Record<string, unknown> = BIRTH,
  more: Record<string, unknown> = {}
) {
  const res = await POST(
    new NextRequest('http://localhost/api/year-report', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(key ? { 'x-idempotency-key': key } : {}),
      },
      body: JSON.stringify({ birth, userTimezone: 'America/New_York', ...more }),
    })
  )
  return { status: res.status, body: await res.json() }
}
const bought = (reportId: string) => ({
  status: 200,
  body: { reportId, status: 'completed', charged: true },
})
const owned = (reportId: string) => ({
  status: 200,
  body: expect.objectContaining({ reportId, status: 'completed', charged: false }),
})
const row = (id: string): Row => world.rows.find((r) => r.id === id)!
const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE)
const settleIn = (minutes: number) =>
  settleStaleYearReports(new Date(Date.now() + minutes * MINUTE))
const refundOf = (id: string) => `year-report:${id}`

beforeEach(() => {
  vi.stubEnv('YEAR_REPORT_2027', 'on')
  vi.stubEnv('TWO_REPORTS', 'on')
  vi.stubEnv('ANTHROPIC_API_KEY', '')
  resetWorld(START)
  vi.mocked(consumeCredits).mockClear()
  model.mockClear()
  readFacts.mockReset().mockResolvedValue(FACTS)
  writeReport.mockReset().mockReturnValue(REPORT as unknown as YearlyReport)
})
afterEach(() => {
  expect(model).not.toHaveBeenCalled()
  vi.unstubAllEnvs()
})

describe('who may buy', () => {
  it('sales closed: 404, nothing is looked up or charged', async () => {
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    const res = await POST(new NextRequest('http://localhost/api/year-report', { method: 'POST' }))
    expect(res.status).toBe(404)
    expect(readFacts).not.toHaveBeenCalled()
  })

  it('signed out: 401', async () => {
    world.session = null
    expect((await buy()).status).toBe(401)
    expect(consumeCredits).not.toHaveBeenCalled()
  })

  it('no key: 400. A wrong birthday, an unknown field or an unknown answer: 422', async () => {
    expect((await buy(null)).status).toBe(400)
    expect((await buy('k', { birthDate: 'nope' })).status).toBe(422)
    expect((await buy('k', BIRTH, { extra: 1 })).status).toBe(422)
    expect((await buy('k', BIRTH, { answer: 'married' })).status).toBe(422)
    expect(consumeCredits).not.toHaveBeenCalled()
  })

  it('too few credits: 402 with both numbers, no row, no lock left', async () => {
    world.balance = PRICE - 1
    expect(await buy()).toEqual({
      status: 402,
      body: expect.objectContaining({
        error: 'insufficient_credits',
        required: PRICE,
        remaining: PRICE - 1,
      }),
    })
    expect(readFacts).not.toHaveBeenCalled()
    expect(consumeCredits).not.toHaveBeenCalled()
    expect(world.rows).toEqual([])
    expect(world.claims.size).toBe(0)
  })
})

describe('one purchase', () => {
  it('charges the price once and keeps the report with both versions', async () => {
    expect(await buy('key-1', BIRTH, { answer: 'with' })).toEqual(bought('yr_1'))
    expect(vi.mocked(consumeCredits).mock.calls).toEqual([
      ['user-A', 'reading', PRICE, { apiRoute: 'year-report', activityRef: 'yr_1' }],
    ])
    expect(world.balance).toBe(START - PRICE)
    expect(world.refunds).toEqual([])
    // The lock stays: this key means this report from now on.
    expect(world.released).toEqual([])
    expect(row('yr_1')).toMatchObject({ status: 'completed', chargedCredits: PRICE })
    expect(parseYearReportContent(row('yr_1').content)).toEqual({
      kind: 'v4',
      answer: 'with',
      report: REPORT,
    })
    expect(Object.keys(REPORT.versions)).toEqual(['single', 'with'])
  })

  it('works out the facts before the charge and writes the texts after it', async () => {
    const steps: string[] = []
    const paid = () => (world.consumes.length ? 'paid' : 'not paid')
    readFacts.mockImplementation(async () => (steps.push(`facts: ${paid()}`), FACTS))
    writeReport.mockImplementation(() => (steps.push(`texts: ${paid()}`), REPORT))
    await buy()
    expect(steps).toEqual(['facts: not paid', 'texts: paid'])
  })

  it('keeps no name, no town and no answer with the birthday', async () => {
    await buy('key-1', BIRTH, { answer: 'single' })
    expect(row('yr_1').birthSnapshot).toEqual({
      v: 1,
      birthDate: '1994-03-12',
      birthTime: '14:20',
      timeUnknown: false,
      gender: 'female',
      latitude: 41.8781,
      longitude: -87.6298,
      birthTz: 'America/Chicago',
      cityUnknown: false,
      datesTz: 'America/New_York',
    })
  })

  it('without an answer the report opens as "rather not say"', async () => {
    await buy()
    expect(parseYearReportContent(row('yr_1').content)).toMatchObject({ answer: 'unsaid' })
  })
})

describe('nobody pays twice for the same birthday', () => {
  it('the same key again, during and after the making', async () => {
    let save!: () => void
    world.saveGate = new Promise((r) => (save = r))
    const first = buy()
    await vi.waitFor(() => expect(row('yr_1')?.status).toBe('generating'))
    expect((await buy()).body).toMatchObject({
      reportId: 'yr_1',
      status: 'generating',
      charged: false,
    })
    save()
    expect(await first).toEqual(bought('yr_1'))
    expect(await buy()).toEqual(owned('yr_1'))
    expect(world.consumes).toEqual([PRICE])
  })

  it('the same key after its lock ran out, while the first is still being made', async () => {
    let save!: () => void
    world.saveGate = new Promise((r) => (save = r))
    const first = buy()
    await vi.waitFor(() => expect(row('yr_1')?.status).toBe('generating'))
    world.claims.clear()
    expect((await buy()).body).toMatchObject({ reportId: 'yr_1', charged: false, replay: true })
    save()
    await first
    expect(world.consumes).toEqual([PRICE])
  })

  it('a new key, the birthday written in another way, or another answer', async () => {
    await buy('key-1', BIRTH, { answer: 'single' })
    const again = { ...BIRTH, birthTime: '14:20', latitude: 41.87811 }
    expect(await buy('key-2', again)).toEqual(owned('yr_1'))
    expect(await buy('key-3', BIRTH, { answer: 'with' })).toEqual(owned('yr_1'))
    expect(await buy('key-4', BIRTH, { answer: 'unsaid' })).toEqual(owned('yr_1'))
    expect(world.consumes).toEqual([PRICE])
    expect(world.rows).toHaveLength(1)
  })

  it('somebody who bought the report before the change gets that one, free', async () => {
    await buy()
    row('yr_1').content = '{"v":3}'
    expect(await buy('key-9')).toEqual(owned('yr_1'))
    expect(row('yr_1').content).toBe('{"v":3}')
    expect(world.consumes).toEqual([PRICE])
  })

  it('two tabs at the same moment: one charge, one report for both', async () => {
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    readFacts.mockImplementation(async () => (await gate, FACTS))
    const tabs = [buy('tab-1'), buy('tab-2')]
    await vi.waitFor(() => expect(readFacts).toHaveBeenCalledTimes(2))
    open()
    const answers = await Promise.all(tabs)
    expect(world.consumes).toEqual([PRICE])
    expect(world.rows).toHaveLength(1)
    expect(answers.map((a) => a.body.reportId)).toEqual(['yr_1', 'yr_1'])
    expect(answers.map((a) => a.body.charged).sort()).toEqual([false, true])
    expect(world.released.some((k) => k.includes('tab-'))).toBe(true)
  })

  it('a lock whose attempt is over: the living report of this birthday, else 409', async () => {
    await buy('k-1')
    Object.assign(row('yr_1'), { status: 'failed', idempotencyKey: null, refundedAt: new Date() })
    expect((await buy('k-1')).status).toBe(409)
    expect(await buy('k-2')).toEqual(bought('yr_2'))
    row('yr_2').status = 'generating'
    expect((await buy('k-1')).body).toMatchObject({ reportId: 'yr_2', charged: false })
    expect(world.consumes).toEqual([PRICE, PRICE])
  })

  it('another birthday is another report', async () => {
    await buy('key-1')
    expect(await buy('key-2', OTHER)).toEqual(bought('yr_2'))
    expect(world.consumes).toEqual([PRICE, PRICE])
  })
})

describe('what breaks before the charge costs nothing', () => {
  it('the planets are not available: 503, lock released', async () => {
    readFacts.mockRejectedValue(new ReportFactsError('planets are not available'))
    expect(await buy()).toEqual({ status: 503, body: { error: 'engine_unavailable' } })
    expect(consumeCredits).not.toHaveBeenCalled()
    expect(world.rows).toEqual([])
    expect(world.claims.size).toBe(0)
  })

  it('anything else in the facts or in the calendar: 500, lock released', async () => {
    readFacts.mockRejectedValue(new Error('unexpected'))
    expect((await buy()).status).toBe(500)
    expect(consumeCredits).not.toHaveBeenCalled()
    expect(world.rows).toEqual([])
    expect(world.claims.size).toBe(0)
  })
})

describe('what breaks after the charge gives the credits back, once', () => {
  const backOnce = (id: string) => {
    expect(world.refunds).toEqual([refundOf(id)])
    expect(world.balance).toBe(START)
    expect(row(id)).toMatchObject({ status: 'failed', chargedCredits: PRICE, idempotencyKey: null })
    expect(row(id).refundedAt).toBeInstanceOf(Date)
    expect(world.claims.size).toBe(0)
  }

  it('the texts cannot be written; the same key buys again afterwards', async () => {
    writeReport.mockImplementationOnce(() => {
      throw new Error('a table has a hole')
    })
    expect(await buy()).toEqual({ status: 500, body: { error: 'year_report_failed' } })
    expect(world.consumes).toEqual([PRICE])
    backOnce('yr_1')
    expect(row('yr_1').content).toBe('')
    expect(await buy()).toEqual(bought('yr_2'))
    expect(world.consumes).toEqual([PRICE, PRICE])
    expect(world.refunds).toEqual([refundOf('yr_1')])
  })

  it('saving fails once: it is tried again and the report is there', async () => {
    world.fault.markCompleted = 'once'
    expect(await buy()).toEqual(bought('yr_1'))
    expect(row('yr_1').status).toBe('completed')
    expect(world.refunds).toEqual([])
  })

  it('saved, but the answer got lost: the second try finds the report', async () => {
    world.fault.markCompleted = 'afterCommit'
    expect(await buy()).toEqual(bought('yr_1'))
    expect(row('yr_1').status).toBe('completed')
    expect(world.refunds).toEqual([])
  })

  it('the clean-up closed the attempt between two saves: no "done" either', async () => {
    world.fault.markCompleted = 'settledMeanwhile'
    expect(await buy()).toEqual({ status: 500, body: { error: 'year_report_failed' } })
    expect(row('yr_1').status).toBe('failed')
  })

  it('saving fails twice', async () => {
    world.fault.markCompleted = 'always'
    expect((await buy()).status).toBe(500)
    backOnce('yr_1')
    expect(row('yr_1').failReason).toBe('persist_failed')
  })

  it('the row cannot go on to "being made"', async () => {
    world.fault.markGenerating = 'false'
    expect((await buy()).status).toBe(500)
    expect(writeReport).not.toHaveBeenCalled()
    backOnce('yr_1')
  })

  it('the clean-up closed the attempt first: no "done" for a report nobody can read', async () => {
    let save!: () => void
    world.saveGate = new Promise((r) => (save = r))
    const slow = buy()
    await vi.waitFor(() => expect(row('yr_1')?.status).toBe('generating'))
    await settleIn(20)
    save()
    expect((await slow).status).toBe(500)
    expect(world.refunds).toEqual([refundOf('yr_1')])
    expect(world.balance).toBe(START)
    expect(row('yr_1').status).toBe('failed')
  })

  it('the failure cannot be written down: the clean-up pays back once, also after a day', async () => {
    writeReport.mockImplementationOnce(() => {
      throw new Error('a table has a hole')
    })
    world.fault.markFailed = 'once'
    await buy('k-a')
    expect(row('yr_1').status).toBe('generating')
    expect(world.refunds).toEqual([])
    row('yr_1').createdAt = ago(20)
    await buy('k-b', OTHER)
    expect(world.refunds).toEqual([refundOf('yr_1')])
    world.refundMarks.clear()
    row('yr_1').createdAt = ago(25 * 60)
    await buy('k-c', THIRD)
    expect(world.refunds).toEqual([refundOf('yr_1')])
    expect(world.balance).toBe(START - 2 * PRICE)
  })

  it('the refund itself fails: the clean-up repeats it once', async () => {
    writeReport.mockImplementationOnce(() => {
      throw new Error('a table has a hole')
    })
    world.fault.refundOnce = true
    await buy('k-a')
    expect(row('yr_1')).toMatchObject({ status: 'failed', refundedAt: null })
    expect(world.refunds).toEqual([])
    row('yr_1').createdAt = ago(20)
    await buy('k-b', OTHER)
    world.refundMarks.clear()
    await buy('k-c', THIRD)
    expect(world.refunds).toEqual([refundOf('yr_1')])
  })

  it('charged, then the database is gone: the clean-up finds the charge in the ledger', async () => {
    world.fault.markGenerating = 'throw'
    world.fault.markFailed = 'always'
    expect((await buy()).status).toBe(500)
    expect(row('yr_1').status).toBe('pending')
    expect(world.refunds).toEqual([])
    world.fault.markFailed = null
    expect(await settleIn(20)).toBe(1)
    expect(row('yr_1').failReason).toBe('stale_pending')
    expect(world.refunds).toEqual([refundOf('yr_1')])
    expect(world.balance).toBe(START)
    world.refundMarks.clear()
    await settleIn(26 * 60)
    expect(world.refunds).toEqual([refundOf('yr_1')])
  })
})

describe('the answer of the charge gets lost', () => {
  it('it went through: paid back once, 503, and a new try works', async () => {
    world.fault.charge = 'afterCommit'
    expect((await buy('k-1')).status).toBe(503)
    expect(world.refunds).toEqual([refundOf('yr_1')])
    expect(world.balance).toBe(START)
    expect(row('yr_1')).toMatchObject({ status: 'failed', failReason: 'charge_error' })
    world.fault.charge = null
    expect(await buy('k-2')).toEqual(bought('yr_2'))
  })

  it('it did not go through: the row waits, nothing is paid back', async () => {
    world.fault.charge = 'beforeCommit'
    expect((await buy()).status).toBe(503)
    expect(row('yr_1')).toMatchObject({ status: 'pending', chargedCredits: 0 })
    await settleIn(20)
    expect(row('yr_1')).toMatchObject({ status: 'failed', chargedCredits: 0 })
    expect(world.refunds).toEqual([])
    expect(world.balance).toBe(START)
  })

  it('it lands a moment later: the clean-up finds it and pays back once', async () => {
    world.fault.charge = 'lateCommit'
    expect((await buy()).status).toBe(503)
    expect(world.refunds).toEqual([])
    world.landing.forEach((land) => land())
    expect(world.consumes).toEqual([PRICE])
    await settleIn(20)
    await settleIn(48 * 60)
    expect(world.refunds).toEqual([refundOf('yr_1')])
    expect(world.balance).toBe(START)
  })

  it('the ledger cannot be read: the row waits until it can', async () => {
    world.fault.charge = 'afterCommit'
    world.fault.ledger = true
    expect((await buy()).status).toBe(503)
    expect(await settleIn(20)).toBe(0)
    expect(row('yr_1').status).toBe('pending')
    world.fault.ledger = false
    expect(await settleIn(20)).toBe(1)
    expect(world.refunds).toEqual([refundOf('yr_1')])
    expect(world.balance).toBe(START)
  })
})

it('switch off: the answer is an unknown field, as before', async () => {
  vi.stubEnv('TWO_REPORTS', '')
  expect((await buy('k', BIRTH, { answer: 'single' })).status).toBe(422)
  expect(readFacts).not.toHaveBeenCalled()
  expect(consumeCredits).not.toHaveBeenCalled()
})
