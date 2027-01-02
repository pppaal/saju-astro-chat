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
import { madeUpCounts, madeUpMonth } from './madeUpMonth'
import { madeUpReport } from './madeUpReport'
import { madeUpState } from './madeUpState'
import {
  aiMayAct,
  fixedChange,
  noteFixedChange,
  postExample,
  postGoal,
  readMonths,
  readSales,
  readState,
  saveLastRun,
  saveMonth,
  savePlan,
  saveVerdict,
  servedCards,
  setStopped,
  undoChange,
  writeStartValues,
  type NewMonth,
  type NewPlan,
} from '@/lib/sales/store'
import {
  FIRST_CARDS,
  FIRST_VALUES,
  START_VALUES,
  type CardChange,
  type ChangeVerdict,
  type SalesState,
} from '@/lib/sales/types'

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
/** What the first version kept: three cards and no word of anything newer. */
const put = (
  state: Partial<Omit<SalesState, 'cards'>> & { cards?: Partial<SalesState['cards']> }
) =>
  kept.set(
    'sales:state',
    JSON.stringify({ v: 1, cards: FIRST_CARDS, changes: [], plan: null, lastRun: null, ...state })
  )
const now = () => JSON.parse(kept.get('sales:state') as string) as SalesState
const EMPTY = madeUpState()
const FIRST_SERVED = { ...FIRST_CARDS, year_top: 'year_none' }
const plan: NewPlan = {
  plan: {
    at: NOW.toISOString(),
    reason: 'weekly',
    stuck: '가',
    cause: '나',
    week: '다',
    order: { id: 'visitors', counts: '마' },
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
      state: EMPTY,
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
    expect(state.cards).toEqual({ ...FIRST_VALUES, calendar: 'calendar_ask' })
    expect(state.changes.map((one) => one.id)).toEqual(['c1'])
    expect(state.plan).toBeNull()
    expect(state.lastRun?.outcome).toBe('looked')
  })

  it.each(['text', 7, null, [], { cards: [], changes: 'x' }])(
    'nonsense %j is an empty state',
    (raw) => expect(readState(raw)).toEqual(EMPTY)
  )

  it('what the first version kept is read whole; the new places are at their first value', () => {
    const old = {
      v: 1,
      cards: { calendar: 'calendar_ask', couple: 'couple_today', daily: 'daily_three' },
      changes: [change()],
      plan: {
        at: NOW.toISOString(),
        reason: 'weekly',
        stuck: '가',
        cause: '나',
        week: '다',
        pick: 'calendar_ask',
        proposal: '라',
        fromCode: ['proposal'],
      },
      lastRun: { at: NOW.toISOString(), outcome: 'thought' },
    }
    const state = readState(old)
    expect(state).toEqual({
      ...EMPTY,
      cards: { ...FIRST_VALUES, ...old.cards },
      changes: old.changes,
      plan: { ...old.plan, order: null },
      lastRun: old.lastRun,
    })
    // And the other way round: every name the first version reads is still there.
    for (const name of Object.keys(old)) expect(state).toHaveProperty(name)
  })

  it('keeps what belongs to the new places, and drops what nobody knows', () => {
    const verdict: ChangeVerdict = {
      at: NOW.toISOString(),
      is: 'cannot_tell',
      because: 'overlap',
      before: { seen: 40, pressed: 'none' },
      after: { seen: 41, pressed: 'none' },
    }
    const goal = change({
      id: 'g',
      place: 'post_goal',
      from: 'goal_own',
      to: 'goal_year',
      start: true,
      verdict,
    })
    const fixed = { id: 'f', at: NOW.toISOString(), what: 'threads_places' }
    const state = readState({
      cards: { post_goal: 'goal_year', year_top: 'goal_year' },
      changes: [goal, change({ place: 'nowhere' as never })],
      fixed: [fixed, { ...fixed, what: 'something' }, 7],
      pauses: [{ from: NOW.toISOString(), to: NOW.toISOString() }, { from: 'x' }],
      orders: [
        { at: NOW.toISOString(), id: 'door' },
        { at: NOW.toISOString(), id: 'refund' },
      ],
      startedAt: NOW.toISOString(),
      ordersReadAt: 'yesterday',
    })
    expect(state.cards).toEqual({ ...FIRST_VALUES, post_goal: 'goal_year' })
    expect(state.changes).toEqual([goal])
    expect(state.fixed).toEqual([fixed])
    expect(state.pauses).toHaveLength(1)
    expect(state.orders).toEqual([{ at: NOW.toISOString(), id: 'door' }])
    expect(state.startedAt).toBe(NOW.toISOString())
    expect(state.ordersReadAt).toBeNull()
  })
})

describe('what the free pages show', () => {
  it('the chosen cards, only while it is on', async () => {
    put({ cards: { ...FIRST_CARDS, calendar: 'calendar_ask' } })
    expect((await servedCards()).calendar).toBe('calendar_ask')
    await setStopped(true, BY, NOW)
    expect(await servedCards()).toEqual(FIRST_SERVED)
    await setStopped(false, BY, NOW)
    expect((await servedCards()).calendar).toBe('calendar_ask')
  })

  it('first cards when Redis is away or SALES_AI is off', async () => {
    put({ cards: { ...FIRST_CARDS, calendar: 'calendar_ask' } })
    redis.down = true
    expect(await servedCards()).toEqual(FIRST_SERVED)
    redis.down = false
    for (const off of ['off', ' OFF ', 'false', '0']) {
      vi.stubEnv('SALES_AI', off)
      expect(await servedCards(), off).toEqual(FIRST_SERVED)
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
    expect(now().cards).toEqual(FIRST_VALUES)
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
    expect(state.plan).toMatchObject({
      stuck: '가',
      pick: 'couple_ask',
      order: { id: 'visitors', counts: '마' },
    })
    expect(state.orders).toEqual([{ at: NOW.toISOString(), id: 'visitors' }])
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
    expect(now().cards).toEqual(FIRST_VALUES)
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
    expect(now().cards).toEqual(FIRST_VALUES)
    expect(now().plan).toMatchObject({ stuck: '가', pick: null })
  })

  it('the report was closed meanwhile: no 2027 card', async () => {
    const year: NewPlan = { ...plan, pick: { place: 'couple', card: 'couple_year', why: '' } }
    expect(await savePlan(year, NOW, false, seen)).toBe(true)
    expect(now().cards).toEqual(FIRST_VALUES)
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
    expect(await after(20_000, servedCards())).toEqual(FIRST_SERVED)
    expect(await after(20_000, postGoal('2027-01-20'))).toBe('goal_own')
    expect(await after(20_000, postExample('2027-01-20'))).toBe('ex_none')
    expect(await after(20_000, aiMayAct(NOW))).toBe(false)
    expect(await after(20_000, noteFixedChange('threads_places', NOW))).toBe(false)
    expect(await after(20_000, writeStartValues(NOW))).toBe('no_store')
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

describe('what the social code reads', () => {
  const chosen = {
    cards: { ...FIRST_VALUES, post_goal: 'goal_year', post_example: 'ex_year' },
  } as const

  it('the chosen values, until the last day of 2027 posts', async () => {
    put(chosen)
    expect(await postGoal('2027-02-06')).toBe('goal_year')
    expect(await postExample('2027-02-06')).toBe('ex_year')
    expect(await postGoal('2027-02-07')).toBe('goal_calendar')
    expect(await postExample('2027-02-07')).toBe('ex_calendar')
    expect(await postGoal('2027-01-20', { visitorWaits: true })).toBe('goal_year')
  })

  it('nothing leads to 2027 while the report is not on sale', async () => {
    put({ cards: { ...chosen.cards, year_top: 'year_price', calendar: 'calendar_year' } })
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    expect(await postGoal('2027-01-20')).toBe('goal_calendar')
    expect(await postExample('2027-01-20')).toBe('ex_calendar')
    expect(await servedCards()).toEqual(FIRST_SERVED)
  })

  it('what was live before, and no permission, when it is stopped, switched off or Redis is away', async () => {
    put(chosen)
    expect(await aiMayAct(NOW)).toBe(true)
    const nothing = async () => {
      expect(await postGoal('2027-01-20')).toBe('goal_own')
      expect(await postExample('2027-01-20')).toBe('ex_none')
      expect(await aiMayAct(NOW)).toBe(false)
    }
    await setStopped(true, BY, NOW)
    await nothing()
    await setStopped(false, BY, NOW)
    vi.stubEnv('SALES_AI', 'off')
    await nothing()
    vi.stubEnv('SALES_AI', '')
    redis.down = true
    await nothing()
  })
})

describe('start values', () => {
  it('are written once, each as a line that can be taken back', async () => {
    expect(await writeStartValues(NOW)).toBe('written')
    // The page gives a reason for each of them.
    for (const { start, why } of now().changes)
      expect([start, why]).toEqual([true, expect.stringMatching(/요\.$/)])
    expect(new Set(now().changes.map(({ why }) => why)).size).toBe(now().changes.length)
    expect(now().cards).toEqual(START_VALUES)
    expect(now().startedAt).toBe(NOW.toISOString())
    expect(
      now()
        .changes.map((one) => one.place)
        .sort()
    ).toEqual(['calendar', 'post_example', 'post_goal', 'year_top'])
    expect(now().changes.every((one) => one.start === true)).toBe(true)
    expect(logAdminAction).toHaveBeenCalledTimes(4)
    expect(await writeStartValues(NOW)).toBe('already')

    const goal = now().changes.find((one) => one.place === 'post_goal') as CardChange
    expect(await undoChange(goal.id, BY, NOW)).toBe('done')
    expect(now().cards.post_goal).toBe('goal_own')
    // Taken back stays taken back.
    expect(await writeStartValues(NOW)).toBe('already')
    expect(now().cards.post_goal).toBe('goal_own')
  })

  it('leave alone what somebody has changed before', async () => {
    put({ cards: { ...FIRST_CARDS }, changes: [change({ undoneAt: '2027-02-03T11:10:00Z' })] })
    expect(await writeStartValues(NOW)).toBe('written')
    expect(now().cards).toEqual({ ...START_VALUES, calendar: 'calendar_today' })
    expect(now().changes).toHaveLength(4)
  })

  it('wait while it is stopped or switched off', async () => {
    await setStopped(true, BY, NOW)
    expect(await writeStartValues(NOW)).toBe('not_now')
    await setStopped(false, BY, NOW)
    vi.stubEnv('SALES_AI', 'off')
    expect(await writeStartValues(NOW)).toBe('not_now')
    vi.stubEnv('SALES_AI', '')
    expect(await writeStartValues(NOW)).toBe('written')
  })

  it('Redis away: nothing, and no line', async () => {
    redis.down = true
    expect(await writeStartValues(NOW)).toBe('no_store')
    expect(logAdminAction).not.toHaveBeenCalled()
  })
})

describe('fixed changes', () => {
  it('are noted once, also while it is stopped', async () => {
    await setStopped(true, BY, NOW)
    logAdminAction.mockClear()
    expect(await fixedChange('threads_places', NOW)).toBeNull()
    expect(await noteFixedChange('threads_places', NOW)).toBe(true)
    expect(await noteFixedChange('threads_places', new Date('2027-02-16T11:10:00Z'))).toBe(true)
    expect(now().fixed).toMatchObject([{ what: 'threads_places', at: NOW.toISOString() }])
    expect(logAdminAction).toHaveBeenCalledTimes(1)
    expect(logAdminAction.mock.calls[0][0]).toMatchObject({
      action: 'sales_fixed_change',
      metadata: { what: 'threads_places' },
    })
  })

  it('only the stopped text can be taken back, and then it is known for good', async () => {
    await noteFixedChange('threads_places', NOW)
    await noteFixedChange('text_stopped', NOW)
    const id = (what: string) => now().fixed.find((one) => one.what === what)?.id as string
    expect(await undoChange(id('threads_places'), BY, NOW)).toBe('not_found')
    expect(await undoChange(id('text_stopped'), BY, NOW)).toBe('done')
    expect(await undoChange(id('text_stopped'), BY, NOW)).toBe('moved_on')
    expect(await noteFixedChange('text_stopped', NOW)).toBe(true)
    expect(await fixedChange('text_stopped', NOW)).toMatchObject({ undoneAt: NOW.toISOString() })
  })

  it('Redis away: not known, and not noted', async () => {
    redis.down = true
    expect(await fixedChange('text_stopped', NOW)).toBe('unread')
    expect(await noteFixedChange('text_stopped', NOW)).toBe(false)
  })
})

describe('verdicts', () => {
  const verdict = (is: ChangeVerdict['is']): ChangeVerdict => ({
    at: NOW.toISOString(),
    is,
    because: 'numbers',
    before: { seen: 100, pressed: 12 },
    after: { seen: 100, pressed: 3 },
  })
  const asked = { ...FIRST_CARDS, calendar: 'calendar_ask' } as const

  it('fewer: the first value comes back by itself and the change counts as taken back', async () => {
    put({ cards: asked, changes: [change()] })
    expect(await saveVerdict('c1', verdict('fewer'), NOW)).toBe('put_back')
    expect(now().cards.calendar).toBe('calendar_today')
    expect(now().changes[0]).toMatchObject({
      undoneAt: NOW.toISOString(),
      verdict: { is: 'fewer' },
    })
    expect(logAdminAction.mock.calls[0][0]).toMatchObject({
      action: 'sales_card_undo',
      adminEmail: 'sales-ai',
      metadata: { from: 'calendar_ask', to: 'calendar_today' },
    })
    expect(await saveVerdict('c1', verdict('more'), NOW)).toBe('moved_on')
  })

  it('fewer after going back to the first value: the value from before returns', async () => {
    put({
      cards: FIRST_CARDS,
      changes: [change({ from: 'calendar_ask', to: 'calendar_today' })],
    })
    expect(await saveVerdict('c1', verdict('fewer'), NOW)).toBe('put_back')
    expect(now().cards.calendar).toBe('calendar_ask')
  })

  it('fewer: what stood there before returns, never a first value that was taken back or did worse', async () => {
    const before = (over: Partial<CardChange>) => [
      change({ id: 'c2', place: 'couple', from: 'couple_ask', to: 'couple_start' }),
      change({ id: 'c1', place: 'couple', from: 'couple_ask', to: 'couple_today', ...over }),
    ]
    for (const over of [{ undoneAt: '2027-02-09T06:10:00Z' }, { verdict: verdict('fewer') }]) {
      put({ cards: { ...FIRST_CARDS, couple: 'couple_start' }, changes: before(over) })
      expect(await saveVerdict('c2', verdict('fewer'), NOW)).toBe('put_back')
      expect(now().cards.couple).toBe('couple_ask')
    }
    // also where the first value is fine: the value from before had won against it
    put({ cards: { ...FIRST_CARDS, couple: 'couple_start' }, changes: before({}).slice(0, 1) })
    await saveVerdict('c2', verdict('fewer'), NOW)
    expect(now().cards.couple).toBe('couple_ask')
  })

  it('fewer, and the value from before is over: the first value, or what stands in for the old one', async () => {
    const late = new Date('2027-02-20T06:10:00Z')
    const last = change({ id: 'c2', place: 'post_goal', from: 'goal_year', to: 'goal_calendar' })
    const cards = { ...FIRST_CARDS, post_goal: 'goal_calendar' } as const
    put({ cards, changes: [last] })
    expect(await saveVerdict('c2', verdict('fewer'), late)).toBe('put_back')
    expect(now().cards.post_goal).toBe('goal_own')

    const example = change({ id: 'c3', place: 'post_example', from: 'ex_year', to: 'ex_couple' })
    const none = change({ id: 'c1', place: 'post_example', from: 'ex_year', to: 'ex_none' })
    const taken = { ...none, undoneAt: '2027-02-09T06:10:00Z' }
    put({ cards: { ...FIRST_CARDS, post_example: 'ex_couple' }, changes: [example, taken] })
    await saveVerdict('c3', verdict('fewer'), late)
    expect(now().cards.post_example).toBe('ex_calendar')
  })

  it.each(['more', 'cannot_tell', 'too_few'] as const)('%s: everything stays', async (is) => {
    put({ cards: asked, changes: [change()] })
    expect(await saveVerdict('c1', verdict(is), NOW)).toBe('kept')
    expect(now().cards.calendar).toBe('calendar_ask')
    expect(now().changes[0].undoneAt).toBeUndefined()
    expect(logAdminAction).not.toHaveBeenCalled()
  })

  it('nothing while it is stopped, and nothing for a change nobody knows', async () => {
    put({ cards: asked, changes: [change()] })
    expect(await saveVerdict('nobody', verdict('fewer'), NOW)).toBe('moved_on')
    await setStopped(true, BY, NOW)
    expect(await saveVerdict('c1', verdict('fewer'), NOW)).toBe('moved_on')
    expect(now().changes[0].verdict).toBeUndefined()
  })
})

it('the days it was stopped are kept for the verdicts', async () => {
  await setStopped(true, BY, NOW)
  const later = new Date('2027-02-17T11:10:00Z')
  await setStopped(false, BY, later)
  expect(now().pauses).toEqual([{ from: NOW.toISOString(), to: later.toISOString() }])
})

describe('the months', () => {
  /** A hundred people came by our posts. */
  const came = madeUpReport(NOW, { labels: { toon_sky: { came: 100 } } })
  const { goal: _goal, ...row } = madeUpMonth()
  const review = (over: Partial<NewMonth> = {}): NewMonth => ({
    row,
    pick: { card: 'goal_calendar', why: '시험해 봐요.' },
    ...over,
  })
  const save = (one: NewMonth) => saveMonth(one, NOW, true, came)

  it('nothing kept yet: no months; a damaged row is left out, a damaged part is unread', async () => {
    expect(await readMonths()).toEqual([])
    const broken = { ...madeUpMonth({ month: '2026-12' }), counts: { site: { visitors: 'many' } } }
    kept.set('sales:months', JSON.stringify([madeUpMonth(), broken, { month: 'May' }, null]))
    const months = await readMonths()
    expect(months).toHaveLength(2)
    expect(months[0]).toEqual(madeUpMonth())
    expect((months[1] as ReturnType<typeof madeUpMonth>).counts).toMatchObject({
      site: { visitors: 'unread', sales: 'unread' },
      products: { year: { came: 'unread' } },
      labels: { toon_sky: { came: 'unread' } },
    })
  })

  it('keeps the row without expiry and takes the direction, with a line by the AI', async () => {
    put({ cards: FIRST_CARDS })
    expect(await save(review())).toBe('saved')
    expect(await readMonths()).toEqual([madeUpMonth({ goal: 'goal_calendar' })])
    expect(expiry.get('sales:months')).toBeNull()
    expect(now().cards.post_goal).toBe('goal_calendar')
    expect(now().changes[0]).toMatchObject({
      place: 'post_goal',
      from: 'goal_own',
      to: 'goal_calendar',
      why: '시험해 봐요.',
    })
    expect(now().lastRun).toEqual({ at: NOW.toISOString(), outcome: 'reviewed' })
    expect(logAdminAction.mock.calls[0][0]).toMatchObject({
      action: 'sales_card_change',
      targetId: 'post_goal',
    })
  })

  it('a month is written once and never again, also by two runs at the same moment', async () => {
    const other = review({ row: { ...row, why: '다른 글' }, pick: null })
    expect((await Promise.all([save(review()), save(other)])).sort()).toEqual(['already', 'saved'])
    const before = kept.get('sales:months')
    expect(await save(other)).toBe('already')
    expect(kept.get('sales:months')).toBe(before)
  })

  it('a new month goes on top, and the older rows stay as they were found', async () => {
    const old = { month: '2026-12', from: 'another version' }
    kept.set('sales:months', JSON.stringify([old]))
    expect(await save(review({ pick: null }))).toBe('saved')
    const rows = JSON.parse(kept.get('sales:months') as string)
    expect(rows.map((one: { month: string }) => one.month)).toEqual(['2027-01', '2026-12'])
    expect(rows[1]).toEqual(old)
    expect(await save(review({ row: { ...row, month: '2026-12' } }))).toBe('already')
  })

  it('the limits say no, or it was stopped meanwhile: the month is kept, the direction stays', async () => {
    const few = madeUpReport(NOW, { labels: { toon_sky: { came: 29 } } })
    expect(await saveMonth(review(), NOW, true, few)).toBe('saved')
    expect(now().cards.post_goal).toBe('goal_own')
    await setStopped(true, BY, NOW)
    expect(await save(review({ row: { ...row, month: '2027-02' } }))).toBe('saved')
    expect(now().changes).toEqual([])
    expect((await readMonths()) as { goal: string }[]).toMatchObject([
      { goal: 'goal_own' },
      { goal: 'goal_own' },
    ])
  })

  it('the week cannot take a direction', async () => {
    const pick: NewPlan['pick'] = { place: 'post_goal', card: 'goal_calendar', why: '' }
    expect(await savePlan({ ...plan, pick }, NOW, true, came)).toBe(true)
    expect(now().cards.post_goal).toBe('goal_own')
  })

  it('the store is away, hangs or holds something else: unread, and nothing is written', async () => {
    kept.set('sales:months', JSON.stringify({ not: 'a list' }))
    expect(await readMonths()).toBe('unread')
    expect(await save(review())).toBe('no_store')
    expect(JSON.parse(kept.get('sales:months') as string)).toEqual({ not: 'a list' })
    expect(kept.has('sales:state')).toBe(false)
    redis.down = true
    expect(await readMonths()).toBe('unread')
    expect(await save(review())).toBe('no_store')
  })

  it('a row with every count is smaller than 6 kB', () => {
    const counts = madeUpCounts({ site: { visitors: 99_999, cents: 9_999_999 } })
    expect(JSON.stringify(madeUpMonth({ counts })).length).toBeLessThan(6_000)
  })
})
