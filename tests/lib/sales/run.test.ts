// One run from end to end, with a made-up report and a made-up answer: when it thinks, what it keeps, what it never does.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const loadSalesReport = vi.hoisted(() => vi.fn())
const callClaude = vi.hoisted(() => vi.fn())
const countPaidWithoutCredits = vi.hoisted(() => vi.fn())
const logAdminAction = vi.hoisted(() => vi.fn(async (_line: unknown) => {}))
vi.mock('@/lib/cache/redis-cache', async () => (await import('./fakeRedis')).cacheFake)
vi.mock('@/lib/auth/adminAudit', () => ({ logAdminAction }))
vi.mock('@/lib/sales/report', () => ({ loadSalesReport }))
vi.mock('@/lib/sales/watch', async (original) => ({
  ...(await original<typeof import('@/lib/sales/watch')>()),
  countPaidWithoutCredits,
}))
vi.mock('@/lib/db/prisma', () => ({ prisma: {} }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/llm/claude', async (original) => ({
  extractJsonObject: (await original<typeof import('@/lib/llm/claude')>()).extractJsonObject,
  isClaudeAvailable: () => true,
  callClaude,
}))

import { emptyRedis, kept, redis } from './fakeRedis'
import { madeUpReport, type MadeUp } from './madeUpReport'
import { madeUpState } from './madeUpState'
import { reasonToThink, runSales } from '@/lib/sales/run'
import { setStopped } from '@/lib/sales/store'
import { FIRST_VALUES, START_VALUES, type SalesPlan, type SalesState } from '@/lib/sales/types'

const MONDAY = new Date('2027-02-15T11:10:00Z')
const TUESDAY = new Date('2027-02-16T11:10:00Z')
const BY = { email: 'admin@example.com' }
const say = (pick: number, stuck = '아직 적어서 몰라요.') => ({
  text: JSON.stringify({
    stuck,
    cause: '아마 사이트를 아는 사람이 적은 것일 수 있어요.',
    week: '그대로 두고 한 주 더 세어 보세요.',
    pick,
    pickWhy: '질문 카드를 시험해 봐요.',
    proposal: '캘린더 화면을 휴대폰 크기로 열어 봐 주세요.',
  }),
  usd: 0.2,
  model: 'made-up-model',
  stopReason: 'end_turn',
})
const now = () => JSON.parse(kept.get('sales:state') as string) as SalesState
const report = (over: MadeUp = {}) =>
  loadSalesReport.mockImplementation(async (at: Date) => madeUpReport(at, over))

/** The start values are an old story, so that a test sees only what a run changes. */
const started = madeUpState({ startedAt: '2027-01-04T06:10:00Z' })

beforeEach(() => {
  emptyRedis()
  kept.set('sales:state', JSON.stringify(started))
  vi.stubEnv('SALES_AI', '')
  report()
  callClaude.mockReset().mockResolvedValue(say(2))
  countPaidWithoutCredits.mockReset().mockResolvedValue(0)
  logAdminAction.mockClear()
})
afterEach(() => vi.unstubAllEnvs())

describe('when it thinks', () => {
  const at = (day: string) => new Date(`${day}T11:10:00Z`)
  const plan = (reason: SalesPlan['reason'], day: string) =>
    ({ reason, at: `${day}T11:10:00Z` }) as SalesPlan
  it.each([
    ['Monday', '2027-02-15', 3, null, false, 'weekly'],
    ['another day', '2027-02-16', 3, null, false, null],
    ['the seventh day without a sale', '2027-02-16', 7, null, false, 'dry'],
    ['the eighth', '2027-02-17', 8, null, false, null],
    ['the fourteenth', '2027-02-23', 14, null, false, 'dry'],
    ['a sale yesterday', '2027-02-16', 0, null, false, null],
    ['never sold', '2027-02-16', 'never', null, false, null],
    ['not read', '2027-02-16', 'unread', null, false, null],
    ['the button', '2027-02-16', 3, null, true, 'asked'],
    ['the job twice on a Monday', '2027-02-15', 3, plan('weekly', '2027-02-15'), false, null],
    ['the button before the job', '2027-02-15', 3, plan('asked', '2027-02-15'), false, 'weekly'],
    ['the Monday after', '2027-02-22', 3, plan('weekly', '2027-02-15'), false, 'weekly'],
  ] as const)('%s', (_name, day, daysWithoutSale, kept, asked, reason) => {
    expect(reasonToThink({ daysWithoutSale }, { plan: kept }, at(day), asked)).toBe(reason)
  })

  it('06:10 UTC on Monday is Monday in New York, and 04:59 UTC is still Sunday', () => {
    const on = (iso: string) =>
      reasonToThink({ daysWithoutSale: 1 }, { plan: null }, new Date(iso), false)
    expect(on('2027-02-15T06:10:00Z')).toBe('weekly')
    expect(on('2027-07-05T06:10:00Z')).toBe('weekly')
    expect(on('2027-02-15T04:59:00Z')).toBeNull()
  })
})

describe('a run', () => {
  it('on a quiet day it only looks', async () => {
    expect(await runSales(TUESDAY)).toBe('looked')
    expect(callClaude).not.toHaveBeenCalled()
    expect(now()).toMatchObject({
      cards: FIRST_VALUES,
      plan: null,
      lastRun: { at: TUESDAY.toISOString(), outcome: 'looked' },
    })
  })

  it('on Monday it thinks, keeps the plan, takes the card and writes one line', async () => {
    expect(await runSales(MONDAY)).toBe('thought')
    expect(now()).toMatchObject({
      cards: { ...FIRST_VALUES, calendar: 'calendar_ask' },
      plan: {
        reason: 'weekly',
        pick: 'calendar_ask',
        order: { id: 'visitors', counts: '지난 7일 동안 온 사람은 0명이에요.' },
        fromCode: [],
      },
      changes: [{ place: 'calendar', from: 'calendar_today', to: 'calendar_ask' }],
      lastRun: { outcome: 'thought' },
    })
    expect(logAdminAction).toHaveBeenCalledTimes(1)
  })

  it('the numbers could not be read: nothing is asked or changed, and last week’s plan stays', async () => {
    await runSales(MONDAY)
    const { plan, cards } = now()
    callClaude.mockClear()
    const later = new Date('2027-02-22T11:10:00Z')
    const unread = { last28: { came: 'unread' } } as const
    for (const over of [
      { site: { last28: { visitors: 'unread' } } },
      {
        products: {
          tarot: unread,
          year: unread,
          couple: unread,
          counselor: unread,
          calendar: unread,
        },
      },
    ] satisfies MadeUp[]) {
      report(over)
      for (const asked of [false, true]) expect(await runSales(later, { asked })).toBe('unread')
    }
    expect(callClaude).not.toHaveBeenCalled()
    expect(now()).toMatchObject({
      plan,
      cards,
      lastRun: { at: later.toISOString(), outcome: 'unread' },
    })
    // One product alone is no reason to keep quiet about the others.
    report({ products: { tarot: unread } })
    expect(await runSales(later)).toBe('thought')
  })

  it('few people saw the present cards: no number to pick from, and no change', async () => {
    const few = { shown: 29, pressed: 2 }
    report({ cards: { calendar_today: few, couple_today: few, daily_today: few } })
    expect(await runSales(MONDAY)).toBe('thought')
    expect(now().cards).toEqual(FIRST_VALUES)
    expect(now().plan?.pick).toBeNull()
    const [{ userPrompt }] = callClaude.mock.calls[0]
    expect(userPrompt).toContain('오늘은 0만 고를 수 있어요')
  })

  it('the button twice in a day: two plans, one change', async () => {
    await runSales(TUESDAY, { asked: true })
    callClaude.mockResolvedValue(say(1))
    expect(await runSales(TUESDAY, { asked: true })).toBe('thought')
    expect(now().changes).toHaveLength(1)
    expect(now().plan?.pick).toBeNull()
  })

  it('no pick, no change', async () => {
    callClaude.mockResolvedValue(say(0))
    expect(await runSales(MONDAY)).toBe('thought')
    expect(now().cards).toEqual(FIRST_VALUES)
    expect(logAdminAction).not.toHaveBeenCalled()
  })

  it('the 2027 cards are not in the list while the report is closed', async () => {
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    await runSales(MONDAY)
    const [{ userPrompt }] = callClaude.mock.calls[0]
    const list = (userPrompt as string).split('## 고를 수 있는 번호')[1]
    expect(list).toContain('상담 질문 카드')
    expect(list).not.toContain('2027 미리보기 카드')
  })

  it('a failed call keeps the plan of last week and says so', async () => {
    await runSales(MONDAY)
    callClaude.mockRejectedValue(new Error('made up'))
    const later = new Date('2027-02-22T11:10:00Z')
    expect(await runSales(later)).toBe('ai_failed')
    expect(now().plan?.at).toBe(MONDAY.toISOString())
    expect(now().lastRun).toEqual({ at: later.toISOString(), outcome: 'ai_failed' })
  })

  it('no money left: no call, and it says so', async () => {
    kept.set('sales:spend:2027-02', String(4.9 * 1_000_000))
    expect(await runSales(MONDAY)).toBe('no_money')
    expect(callClaude).not.toHaveBeenCalled()
    expect(now().lastRun?.outcome).toBe('no_money')
  })

  it('two at the same moment: one waits outside and spends nothing', async () => {
    const both = await Promise.all([runSales(MONDAY), runSales(MONDAY)])
    expect(both.sort()).toEqual(['locked', 'thought'])
    expect(callClaude).toHaveBeenCalledTimes(1)
    expect(kept.has('sales:lock:run')).toBe(false)
  })

  it('a payment without credits stands before everything else', async () => {
    countPaidWithoutCredits.mockResolvedValue(2)
    await runSales(MONDAY)
    expect(now().plan?.stuck).toMatch(/^돈을 냈는데 크레딧을 못 받은 결제가 2건 있을 수 있어요\. /)
    for (const nothing of [0, undefined]) {
      countPaidWithoutCredits.mockResolvedValue(nothing)
      await runSales(MONDAY, { asked: true })
      expect(now().plan?.stuck).toBe('아직 적어서 몰라요.')
    }
  })
})

describe('the first run', () => {
  const places = () => now().changes.map((change) => change.place)

  it('writes the start values once, whatever day it is', async () => {
    kept.delete('sales:state')
    expect(await runSales(TUESDAY)).toBe('looked')
    expect(now()).toMatchObject({ cards: START_VALUES, startedAt: TUESDAY.toISOString() })
    expect(places()).toHaveLength(4)
    await runSales(new Date('2027-02-17T11:10:00Z'))
    expect(places()).toHaveLength(4)
  })

  it('takes over what the first version kept and may still change another place', async () => {
    const { v, lastRun, plan } = started
    const change = { id: 'c1', at: '2027-02-01T11:10:00Z', place: 'calendar' }
    kept.set(
      'sales:state',
      JSON.stringify({
        v,
        lastRun,
        plan,
        cards: { calendar: 'calendar_ask', couple: 'couple_today', daily: 'daily_today' },
        changes: [{ ...change, from: 'calendar_today', to: 'calendar_ask', why: '' }],
      })
    )
    callClaude.mockResolvedValue(say(3))
    expect(await runSales(MONDAY)).toBe('thought')
    expect(now().cards).toEqual({
      ...START_VALUES,
      calendar: 'calendar_ask',
      couple: 'couple_ask',
    })
    expect(places()).toEqual(['couple', 'post_goal', 'post_example', 'year_top', 'calendar'])
  })
})

describe('when it does nothing at all', () => {
  const untouched = async (outcome: string) => {
    const before = [...kept.entries()]
    expect(await runSales(MONDAY, { asked: true })).toBe(outcome)
    expect([...kept.entries()]).toEqual(before)
    expect(loadSalesReport).not.toHaveBeenCalled()
    expect(callClaude).not.toHaveBeenCalled()
  }
  beforeEach(() => {
    loadSalesReport.mockClear()
  })

  it('SALES_AI=off', async () => {
    vi.stubEnv('SALES_AI', 'off')
    await untouched('off')
  })
  it('stopped', async () => {
    await setStopped(true, BY, MONDAY)
    await untouched('stopped')
  })
  it('Redis away', async () => {
    redis.down = true
    await untouched('no_store')
  })

  it('stopped while it was thinking: the card stays', async () => {
    callClaude.mockImplementation(async () => {
      await setStopped(true, BY, MONDAY)
      return say(2)
    })
    expect(await runSales(MONDAY)).toBe('thought')
    expect(now().cards).toEqual(FIRST_VALUES)
    expect(now().plan?.pick).toBeNull()
  })

  it('a report that breaks gives the lock back', async () => {
    loadSalesReport.mockRejectedValue(new Error('made up'))
    await expect(runSales(MONDAY)).rejects.toThrow()
    expect(kept.has('sales:lock:run')).toBe(false)
  })
})
