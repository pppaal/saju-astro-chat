// The look at a month inside the daily run: on which day it comes, that it takes the place of the week, that it is written
// once, and what happens when the store, the numbers or the AI are away. All numbers are made up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const loadSalesReport = vi.hoisted(() => vi.fn())
const loadMonthCounts = vi.hoisted(() => vi.fn())
const callClaude = vi.hoisted(() => vi.fn())
const logAdminAction = vi.hoisted(() => vi.fn(async (_line: unknown) => {}))
vi.mock('@/lib/cache/redis-cache', async () => (await import('./fakeRedis')).cacheFake)
vi.mock('@/lib/auth/adminAudit', () => ({ logAdminAction }))
vi.mock('@/lib/sales/report', () => ({
  loadSalesReport,
  loadMonthCounts,
  // Nothing is judged here: run.test.ts does that.
  loadSides: async (dues: unknown[]) => {
    const unread = { seen: 'unread', pressed: 'unread' }
    return dues.map(() => ({ before: unread, after: unread }))
  },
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

import { broken, emptyRedis, kept } from './fakeRedis'
import { madeUpCounts, madeUpMonth } from './madeUpMonth'
import { madeUpReport, type MadeUp } from './madeUpReport'
import { madeUpState } from './madeUpState'
import { MONTH_SYSTEM } from '@/lib/sales/month'
import { SALES_SYSTEM } from '@/lib/sales/prompt'
import { runSales } from '@/lib/sales/run'
import { START_VALUES, type MonthRow, type SalesState } from '@/lib/sales/types'

const at = (day: string) => new Date(`${day}T11:10:00Z`)
/** The first Monday of March. */
const MONDAY = at('2027-03-01')
const WHY = '만화를 본 사람이 그 이야기와 이어지는 것을 바로 볼 수 있어서 이렇게 데려가요.'
const WEEK = {
  stuck: '아직 적어서 몰라요.',
  cause: '아마 사이트를 아는 사람이 적은 것일 수 있어요.',
  week: '한 주 더 세어 봐요.',
  pick: 0,
  pickWhy: '',
  order: 1,
}
/** Answers what it was asked. */
const answers = (month: object = {}) =>
  callClaude.mockImplementation(async ({ systemPrompt }: { systemPrompt: string }) => ({
    text: JSON.stringify(
      systemPrompt === MONTH_SYSTEM ? { pick: 1, why: WHY, order: 1, proposal: '', ...month } : WEEK
    ),
    usd: 0.2,
    model: 'made-up-model',
    stopReason: 'end_turn',
  }))
const asked = () =>
  callClaude.mock.calls.map(([{ systemPrompt }]) =>
    systemPrompt === MONTH_SYSTEM ? 'month' : systemPrompt === SALES_SYSTEM ? 'week' : 'else'
  )
const factsOf = (n: number) => callClaude.mock.calls[n][0].userPrompt as string

const state = () => JSON.parse(kept.get('sales:state') as string) as SalesState
const months = () => JSON.parse(kept.get('sales:months') ?? '[]') as MonthRow[]
const keep = (rows: MonthRow[]) => kept.set('sales:months', JSON.stringify(rows))
const report = (over: MadeUp = {}) =>
  loadSalesReport.mockImplementation(async (now: Date) =>
    madeUpReport(now, { labels: { toon_tarot: { came: 90 } }, ...over })
  )
const counts = (visitors: number, sales = 0) => madeUpCounts({ site: { visitors, sales } })

const start = {
  id: 's1',
  at: '2027-01-04T06:10:00Z',
  place: 'post_goal',
  from: 'goal_own',
  to: 'goal_year',
  why: '',
  start: true,
} as const

beforeEach(() => {
  emptyRedis()
  kept.set(
    'sales:state',
    JSON.stringify(
      madeUpState({ cards: START_VALUES, startedAt: '2027-01-04T06:10:00Z', changes: [start] })
    )
  )
  keep([madeUpMonth({ whole: false })])
  report()
  loadMonthCounts.mockReset().mockResolvedValue(counts(655, 1))
  callClaude.mockReset()
  answers()
  logAdminAction.mockClear()
})
afterEach(() => vi.unstubAllEnvs())

describe('the first Monday of a month', () => {
  it('belongs to the month before: one look, one row, and the week waits', async () => {
    expect(await runSales(MONDAY)).toBe('reviewed')
    expect(asked()).toEqual(['month'])
    expect(loadMonthCounts.mock.calls.map(([month]) => month)).toEqual(['2027-02'])
    const [row, older] = months()
    expect(row).toMatchObject({
      month: '2027-02',
      at: MONDAY.toISOString(),
      whole: true,
      deadButtons: false,
      counts: counts(655, 1),
      why: WHY,
      proposal: '',
      fromCode: false,
      goal: 'goal_own',
    })
    expect(older.month).toBe('2027-01')
    expect(state()).toMatchObject({
      cards: { ...START_VALUES, post_goal: 'goal_own' },
      plan: null,
      lastRun: { outcome: 'reviewed' },
    })
    expect(state().changes[0]).toMatchObject({ place: 'post_goal', to: 'goal_own', why: WHY })
  })

  it('a second run that day only looks, and the next Monday thinks about the week', async () => {
    await runSales(MONDAY)
    const before = kept.get('sales:months')
    expect(await runSales(MONDAY)).toBe('looked')
    expect(await runSales(at('2027-03-08'))).toBe('thought')
    expect(asked()).toEqual(['month', 'week'])
    expect(kept.get('sales:months')).toBe(before)
  })

  it('a run that was missed is made up on the next day', async () => {
    expect(await runSales(at('2027-03-02'))).toBe('reviewed')
    expect(months()[0].month).toBe('2027-02')
  })

  it('before it the week goes on: 1 February is the first look, 25 January none', async () => {
    kept.delete('sales:months')
    expect(await runSales(at('2027-01-25'))).toBe('thought')
    expect(await runSales(at('2027-02-01'))).toBe('reviewed')
    expect(asked()).toEqual(['week', 'month'])
    // The direction of January is 28 days old on 6 February, so nothing else is offered yet.
    expect(factsOf(1)).toContain('이번에는 0만 고를 수 있어요')
    expect(months()[0]).toMatchObject({ month: '2027-01', goal: 'goal_year', deadButtons: true })
    // Nobody had counted December, so it was counted then.
    expect(loadMonthCounts.mock.calls.map(([month]) => month)).toEqual(['2027-01', '2026-12'])
  })

  it('over the turn of the year', async () => {
    keep([madeUpMonth({ month: '2027-11' })])
    expect(await runSales(at('2028-01-03'))).toBe('reviewed')
    expect(months().map(({ month }) => month)).toEqual(['2027-12', '2027-11'])
  })

  it('the button asks about the week, whatever day it is', async () => {
    expect(await runSales(MONDAY, { asked: true })).toBe('thought')
    expect(asked()).toEqual(['week'])
    expect(await runSales(MONDAY)).toBe('reviewed')
  })

  it('a sale of somebody who came by a post keeps the direction', async () => {
    report({
      recentSales: [
        { at: '2027-02-25T11:10:00Z', product: 'tarot', label: 'toon_tarot', pressed: [] },
      ],
    })
    await runSales(MONDAY)
    expect(factsOf(0)).toContain('이번에는 0만')
    expect(months()[0].goal).toBe('goal_year')
  })

  it('has the changes of the month with their verdicts, in the row and in the words', async () => {
    const verdict = {
      at: '2027-02-17T11:10:00Z',
      is: 'more',
      because: 'numbers',
      before: { seen: 71, pressed: 3 },
      after: { seen: 73, pressed: 19 },
    } as const
    const change = {
      id: 'c1',
      at: '2027-02-09T11:10:00Z',
      place: 'couple',
      from: 'couple_today',
      to: 'couple_ask',
      why: '그때의 까닭',
    } as const
    kept.set(
      'sales:state',
      JSON.stringify({
        ...state(),
        cards: { ...START_VALUES, couple: 'couple_ask' },
        changes: [{ ...change, verdict }, start],
      })
    )
    await runSales(MONDAY)
    const [row] = months()
    expect(row.changes).toMatchObject([{ place: 'couple', to: 'couple_ask', verdict }])
    expect(row.helped).toContain('커플 결과 아래')
    expect(factsOf(0)).toContain('판정: 늘었어요.')
    expect(JSON.stringify(row)).not.toContain('그때의 까닭')
  })
})

describe('two whole months with people and no sale', () => {
  it('the row holds a proposal and the order that asks for the yes', async () => {
    keep([madeUpMonth({ counts: counts(600) })])
    loadMonthCounts.mockResolvedValue(counts(655))
    answers({ proposal: '' })
    await runSales(MONDAY)
    expect(months()[0].proposal).toContain('어떨까요?')
    expect(months()[0].order?.id).toBe('month_offer')
  })

  it('a month that was not counted from its first day is no empty month', async () => {
    keep([madeUpMonth({ counts: counts(600), whole: false })])
    loadMonthCounts.mockResolvedValue(counts(655))
    await runSales(MONDAY)
    expect(months()[0].proposal).toBe('')
    expect(months()[0].order?.id).not.toBe('month_offer')
  })
})

describe('when something is away', () => {
  it('the AI: it is asked again on the next days, and then the code writes the row', async () => {
    callClaude.mockRejectedValue(new Error('made up'))
    for (const day of ['2027-03-01', '2027-03-02', '2027-03-03']) {
      expect(await runSales(at(day))).toBe('ai_failed')
      expect(state().lastRun?.outcome).toBe('ai_failed')
      expect(months()).toHaveLength(1)
    }
    expect(await runSales(at('2027-03-04'))).toBe('reviewed')
    expect(asked()).toEqual(['month', 'month', 'month', 'month'])
    expect(months()[0]).toMatchObject({
      month: '2027-02',
      goal: 'goal_year',
      fromCode: true,
      why: '글이 데려가는 곳은 그대로 둬요.',
    })
    expect(state().cards).toEqual(START_VALUES)
  })

  it('the money: the same, without a call', async () => {
    kept.set('sales:spend:2027-03', String(4.9 * 1_000_000))
    expect(await runSales(MONDAY)).toBe('no_money')
    expect(await runSales(at('2027-03-04'))).toBe('reviewed')
    expect(callClaude).not.toHaveBeenCalled()
  })

  it('a part of the month: the week goes on, and after three days the row is written without it', async () => {
    const part = madeUpCounts({
      site: { visitors: 655 },
      products: { tarot: { signin: 'unread' } },
    })
    loadMonthCounts.mockResolvedValue(part)
    expect(await runSales(MONDAY)).toBe('thought')
    expect(asked()).toEqual(['week'])
    expect(months()).toHaveLength(1)
    expect(await runSales(at('2027-03-04'))).toBe('reviewed')
    expect(months()[0].counts.products.tarot.signin).toBe('unread')
  })

  it('the whole month: no row, however late it is', async () => {
    loadMonthCounts.mockResolvedValue(madeUpCounts({ site: { visitors: 'unread' } }))
    expect(await runSales(at('2027-03-20'))).toBe('looked')
    expect(months()).toHaveLength(1)
  })

  it('the older months: nobody knows what was looked at, so the week goes on', async () => {
    broken.add('sales:months')
    expect(await runSales(MONDAY)).toBe('thought')
    expect(asked()).toEqual(['week'])
    expect(loadMonthCounts).not.toHaveBeenCalled()
  })

  it('a refused reason: the direction stays and the row says that code wrote it', async () => {
    answers({ why: '온 사람이 655명이라서 그래요.' })
    expect(await runSales(MONDAY)).toBe('reviewed')
    expect(months()[0]).toMatchObject({ goal: 'goal_year', fromCode: true })
  })
})
