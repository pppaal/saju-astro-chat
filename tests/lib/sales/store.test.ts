// What the sales AI keeps: read piece by piece, written under one lock, undone only while it still stands there, and
// nothing at all while Redis is away or somebody has stopped it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const logAdminAction = vi.hoisted(() => vi.fn(async (_line: unknown) => {}))
vi.mock('@/lib/cache/redis-cache', async () => (await import('./fakeRedis')).cacheFake)
vi.mock('@/lib/auth/adminAudit', () => ({ logAdminAction }))
vi.mock('@/lib/db/prisma', () => ({ prisma: {} }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { emptyRedis, expiry, kept, redis } from './fakeRedis'
import { madeUpReport } from './madeUpReport'
import {
  readSales,
  readState,
  saveLastRun,
  savePlan,
  servedCards,
  setStopped,
  undoChange,
  type NewPlan,
} from '@/lib/sales/store'
import { FIRST_CARDS, type CardChange, type SalesState } from '@/lib/sales/types'

const NOW = new Date('2027-02-15T11:10:00Z') // made-up Monday
const BY = { email: 'admin@example.com', userId: 'made-up' }
/** A hundred people saw every card. */
const seen = madeUpReport(NOW)
const change = (over: Partial<CardChange> = {}): CardChange => ({
  id: 'c1',
  at: '2027-02-01T11:10:00Z',
  place: 'calendar',
  from: 'calendar_today',
  to: 'calendar_ask',
  why: '시험해 봐요.',
  ...over,
})
const put = (state: Partial<SalesState>) =>
  kept.set(
    'sales:state',
    JSON.stringify({ v: 1, cards: FIRST_CARDS, changes: [], plan: null, lastRun: null, ...state })
  )
const now = () => JSON.parse(kept.get('sales:state') as string) as SalesState
const plan: NewPlan = {
  plan: {
    at: NOW.toISOString(),
    reason: 'weekly',
    stuck: '가',
    cause: '나',
    week: '다',
    proposal: '라',
    fromCode: [],
  },
  pick: { place: 'couple', card: 'couple_ask', why: '시험해 봐요.' },
}

beforeEach(() => {
  emptyRedis()
  logAdminAction.mockClear()
  vi.stubEnv('SALES_AI', '')
})
afterEach(() => vi.unstubAllEnvs())

describe('reading', () => {
  it('nothing kept yet: on, first cards, no changes, nothing spent', async () => {
    expect(await readSales(NOW)).toEqual({
      mode: 'on',
      state: { v: 1, cards: FIRST_CARDS, changes: [], plan: null, lastRun: null },
      spentUsd: { day: 0, month: 0 },
    })
  })

  it('shows the money of this day and month', async () => {
    kept.set('sales:spend:2027-02', '1250000')
    kept.set('sales:spend:day:2027-02-15', '300000')
    expect((await readSales(NOW)).spentUsd).toEqual({ day: 0.3, month: 1.25 })
  })

  it('Redis away: no_store and no state', async () => {
    redis.down = true
    expect(await readSales(NOW)).toEqual({ mode: 'no_store', state: null, spentUsd: null })
  })

  it('a damaged part does not take the rest with it', () => {
    const state = readState({
      cards: { calendar: 'calendar_ask', couple: 'gone_card', daily: 7 },
      changes: [change(), { id: 'broken' }, change({ id: 'c2', to: 'couple_ask' }), null],
      plan: { at: 'never' },
      lastRun: { at: NOW.toISOString(), outcome: 'looked' },
    })
    expect(state.cards).toEqual({ ...FIRST_CARDS, calendar: 'calendar_ask' })
    expect(state.changes.map((one) => one.id)).toEqual(['c1'])
    expect(state.plan).toBeNull()
    expect(state.lastRun?.outcome).toBe('looked')
  })

  it.each(['text', 7, null, [], { cards: [], changes: 'x' }])(
    'nonsense %j is an empty state',
    (raw) =>
      expect(readState(raw)).toEqual({
        v: 1,
        cards: FIRST_CARDS,
        changes: [],
        plan: null,
        lastRun: null,
      })
  )
})

describe('what the free pages show', () => {
  it('the chosen cards, only while it is on', async () => {
    put({ cards: { ...FIRST_CARDS, calendar: 'calendar_ask' } })
    expect((await servedCards()).calendar).toBe('calendar_ask')
    await setStopped(true, BY, NOW)
    expect(await servedCards()).toEqual(FIRST_CARDS)
    await setStopped(false, BY, NOW)
    expect((await servedCards()).calendar).toBe('calendar_ask')
  })

  it('first cards when Redis is away or SALES_AI is off', async () => {
    put({ cards: { ...FIRST_CARDS, calendar: 'calendar_ask' } })
    redis.down = true
    expect(await servedCards()).toEqual(FIRST_CARDS)
    redis.down = false
    for (const off of ['off', ' OFF ', 'false', '0']) {
      vi.stubEnv('SALES_AI', off)
      expect(await servedCards(), off).toEqual(FIRST_CARDS)
      expect((await readSales(NOW)).mode, off).toBe('off')
    }
    vi.stubEnv('SALES_AI', 'on')
    expect((await servedCards()).calendar).toBe('calendar_ask')
  })
})

describe('stop and start', () => {
  it('is kept without expiry, survives the state, and leaves one line each time something changes', async () => {
    expect(await setStopped(true, BY, NOW)).toBe(true)
    expect(expiry.get('sales:stop')).toBeNull()
    expect(await setStopped(true, BY, NOW)).toBe(true)
    expect((await readSales(NOW)).mode).toBe('stopped')
    expect(await setStopped(false, BY, NOW)).toBe(true)
    expect(await setStopped(false, BY, NOW)).toBe(true)
    expect((await readSales(NOW)).mode).toBe('on')
    expect(logAdminAction.mock.calls.map(([line]) => line)).toMatchObject([
      { action: 'sales_stop', adminEmail: BY.email, adminUserId: BY.userId },
      { action: 'sales_start' },
    ])
  })

  it('Redis away: false, and no line that says it was done', async () => {
    redis.down = true
    expect(await setStopped(true, BY, NOW)).toBe(false)
    expect(logAdminAction).not.toHaveBeenCalled()
  })
})

describe('undo', () => {
  it('puts the card before it back, marks the change and writes one line', async () => {
    put({ cards: { ...FIRST_CARDS, calendar: 'calendar_ask' }, changes: [change()] })
    expect(await undoChange('c1', BY, NOW)).toBe('done')
    expect(now().cards).toEqual(FIRST_CARDS)
    expect(now().changes[0].undoneAt).toBe(NOW.toISOString())
    expect(logAdminAction).toHaveBeenCalledTimes(1)
    expect(logAdminAction.mock.calls[0][0]).toMatchObject({
      action: 'sales_card_undo',
      targetId: 'calendar',
      metadata: { changeId: 'c1', from: 'calendar_ask', to: 'calendar_today' },
    })
    expect(await undoChange('c1', BY, NOW)).toBe('moved_on')
    expect(logAdminAction).toHaveBeenCalledTimes(1)
  })

  it('works while it is stopped', async () => {
    put({ cards: { ...FIRST_CARDS, calendar: 'calendar_ask' }, changes: [change()] })
    await setStopped(true, BY, NOW)
    expect(await undoChange('c1', BY, NOW)).toBe('done')
  })

  it('only the newest change of a place can go back, then the one before it', async () => {
    put({
      cards: { ...FIRST_CARDS, calendar: 'calendar_year' },
      changes: [
        change({ id: 'c2', at: '2027-02-09T11:10:00Z', from: 'calendar_ask', to: 'calendar_year' }),
        change(),
      ],
    })
    expect(await undoChange('c1', BY, NOW)).toBe('moved_on')
    expect(await undoChange('c2', BY, NOW)).toBe('done')
    expect(now().cards.calendar).toBe('calendar_ask')
    expect(await undoChange('c1', BY, NOW)).toBe('done')
    expect(now().cards.calendar).toBe('calendar_today')
  })

  it('an unknown id and Redis away say so', async () => {
    expect(await undoChange('nobody', BY, NOW)).toBe('not_found')
    redis.down = true
    expect(await undoChange('c1', BY, NOW)).toBe('no_store')
  })
})

describe('a new plan', () => {
  it('keeps the text and takes the card, in one value without expiry, with a line by the AI', async () => {
    expect(await savePlan(plan, NOW, true, seen)).toBe(true)
    const state = now()
    expect(state.cards.couple).toBe('couple_ask')
    expect(state.plan).toMatchObject({ stuck: '가', pick: 'couple_ask' })
    expect(state.changes).toHaveLength(1)
    expect(state.changes[0]).toMatchObject({
      place: 'couple',
      from: 'couple_today',
      to: 'couple_ask',
      why: '시험해 봐요.',
    })
    expect(state.lastRun).toEqual({ at: NOW.toISOString(), outcome: 'thought' })
    expect(expiry.get('sales:state')).toBeNull()
    expect(logAdminAction.mock.calls[0][0]).toMatchObject({
      action: 'sales_card_change',
      adminEmail: 'sales-ai',
      targetId: 'couple',
      metadata: { from: 'couple_today', to: 'couple_ask' },
    })
  })

  it('stopped while it was thinking: the text is kept, the card is not taken', async () => {
    await setStopped(true, BY, NOW)
    logAdminAction.mockClear()
    expect(await savePlan(plan, NOW, true, seen)).toBe(true)
    expect(now().cards).toEqual(FIRST_CARDS)
    expect(now().plan?.pick).toBeNull()
    expect(now().changes).toEqual([])
    expect(logAdminAction).not.toHaveBeenCalled()
  })

  it('the limits are looked at again: two runs at the same moment bring one change', async () => {
    const other: NewPlan = { ...plan, pick: { place: 'daily', card: 'daily_ask', why: '' } }
    expect(
      await Promise.all([savePlan(plan, NOW, true, seen), savePlan(other, NOW, true, seen)])
    ).toEqual([true, true])
    expect(now().changes).toHaveLength(1)
  })

  it('few people saw the present card: the text is kept, the card is not taken', async () => {
    const few = madeUpReport(NOW, { cards: { couple_today: { shown: 29, pressed: 4 } } })
    expect(await savePlan(plan, NOW, true, few)).toBe(true)
    expect(now().cards).toEqual(FIRST_CARDS)
    expect(now().plan).toMatchObject({ stuck: '가', pick: null })
  })

  it('the report was closed meanwhile: no 2027 card', async () => {
    const year: NewPlan = { ...plan, pick: { place: 'couple', card: 'couple_year', why: '' } }
    expect(await savePlan(year, NOW, false, seen)).toBe(true)
    expect(now().cards).toEqual(FIRST_CARDS)
  })

  it('keeps at most 60 changes', async () => {
    put({
      changes: Array.from({ length: 60 }, (_, i) =>
        change({ id: `old-${i}`, at: '2026-11-01T11:10:00Z' })
      ),
    })
    await savePlan(plan, NOW, true, seen)
    expect(now().changes).toHaveLength(60)
    expect(now().changes[0].to).toBe('couple_ask')
  })

  it('Redis away: false and no line', async () => {
    redis.down = true
    expect(await savePlan(plan, NOW, true, seen)).toBe(false)
    expect(logAdminAction).not.toHaveBeenCalled()
  })

  it('a lock that was lost writes nothing', async () => {
    const real = (await import('./fakeRedis')).cacheFake
    const read = vi.spyOn(real, 'cacheGetManyResult').mockImplementationOnce(async (keys) => {
      kept.set('sales:lock:state', JSON.stringify('somebody else'))
      return { hit: true, data: keys.map(() => null) }
    })
    expect(await savePlan(plan, NOW, true, seen)).toBe(false)
    expect(kept.has('sales:state')).toBe(false)
    expect(logAdminAction).not.toHaveBeenCalled()
    read.mockRestore()
  })
})

describe('Redis or the database hangs', () => {
  beforeEach(() => vi.useFakeTimers({ now: NOW }))
  afterEach(() => vi.useRealTimers())
  const after = async <T>(ms: number, answer: Promise<T>) => {
    await vi.advanceTimersByTimeAsync(ms)
    return Promise.race([answer, Promise.resolve('still waiting')])
  }

  it('every button and every save gives up instead of waiting for ever', async () => {
    redis.hangs = true
    expect(await after(20_000, setStopped(true, BY, NOW))).toBe(false)
    expect(await after(20_000, setStopped(false, BY, NOW))).toBe(false)
    expect(await after(20_000, undoChange('c1', BY, NOW))).toBe('no_store')
    expect(await after(20_000, savePlan(plan, NOW, true, seen))).toBe(false)
    expect(await after(20_000, saveLastRun('looked', NOW))).toBe(false)
    expect(await after(20_000, servedCards())).toEqual(FIRST_CARDS)
    expect(await after(20_000, readSales(NOW))).toMatchObject({ mode: 'no_store' })
    expect(logAdminAction).not.toHaveBeenCalled()
  })

  it.each([
    ['hangs', () => new Promise<void>(() => {})],
    ['fails', () => Promise.reject(new Error('made up'))],
  ])('an audit line that %s: the stop is saved and said so', async (_name, line) => {
    logAdminAction.mockImplementationOnce(line)
    expect(await after(20_000, setStopped(true, BY, NOW))).toBe(true)
    expect(kept.has('sales:stop')).toBe(true)
    expect(kept.has('sales:lock:state')).toBe(false)
  })
})

describe('the last run', () => {
  it('is written without touching anything else, and the lock is given back', async () => {
    put({ cards: { ...FIRST_CARDS, calendar: 'calendar_ask' }, changes: [change()] })
    expect(await saveLastRun('looked', NOW)).toBe(true)
    expect(now()).toMatchObject({
      cards: { calendar: 'calendar_ask' },
      changes: [{ id: 'c1' }],
      lastRun: { outcome: 'looked' },
    })
    expect(kept.has('sales:lock:state')).toBe(false)
  })
})
