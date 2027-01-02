// What the sales AI keeps in Redis: the value at each place, every change, the last plan and the stop switch.
//
// The state is one value and is only written under one lock, without expiry, so the values and the list of changes always
// agree. While Redis does not answer, nothing is changed and everybody gets the first values.
//
// The rest of the site asks here and never reads the key itself:
//   servedCards()       the free pages (src/app/api/next-card)
//   postGoal(day)       where the posts of a day lead
//   postExample(day)    what the example card of a day shows
//   aiMayAct(now)       may something go out without a tap of the owner
//   noteFixedChange()   a change of the machine that is no lever
//
// The months are a second value. A row is written once and never again.
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { logAdminAction } from '@/lib/auth/adminAudit'
import {
  cacheDel,
  cacheDelIfValue,
  cacheGetManyResult,
  cacheSetIfLocked,
  cacheSetNx,
} from '@/lib/cache/redis-cache'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { socialDayKey } from '@/lib/social/dayKey'
import { logger } from '@/lib/logger'
import { allowedCards, type LimitsReport, type Review } from './allowed'
import { exampleServed, goalServed, servedOnPages, servedValue, standsAt } from './levers'
import { REDIS_MS, soon } from './soon'
import { MICRO, spendKeys } from './spend'
import {
  AI_ACTOR,
  FIRST_VALUES,
  FIXED_CHANGES,
  LABELS,
  LABEL_STEPS,
  MAX_CHANGES,
  MAX_ORDERS,
  MAX_PAUSES,
  MONTH_ORDER_IDS,
  ORDER_IDS,
  PLACES,
  POST_GOALS,
  SALES_AUDIT,
  SALES_KEYS,
  SALES_PRODUCTS,
  SALES_STEPS,
  SITE_STEPS,
  START_VALUES,
  UNDOABLE_FIXED,
  type CardChange,
  type ChangeVerdict,
  type Count,
  type FixedChange,
  type FixedWhat,
  type MonthCounts,
  type MonthRow,
  type Place,
  type PostExample,
  type PostGoal,
  type RunOutcome,
  type SalesActor,
  type SalesMode,
  type SalesPlan,
  type SalesState,
  type SalesStore,
  type ServedCards,
  type Span,
  type ValueId,
  type Values,
} from './types'

/** SALES_AI=off stops thinking and changing. Counting and the admin page keep working. */
function isSalesAiOff(): boolean {
  return ['off', 'false', '0'].includes((process.env.SALES_AI ?? '').trim().toLowerCase())
}

// ── Reading what is kept, piece by piece, so that one damaged part does not take the rest with it ────────────────

const isoTime = z.string().refine((value) => Number.isFinite(Date.parse(value)))
const place = z.enum(PLACES as [Place, ...Place[]])
const count = z.union([z.number(), z.enum(['unread', 'none', 'new'])])
const side = z.object({ seen: count, pressed: count })
const verdictSchema = z.object({
  at: isoTime,
  is: z.enum(['more', 'fewer', 'cannot_tell', 'too_few']),
  because: z.enum(['numbers', 'overlap', 'nothing_before']),
  before: side,
  after: side,
})
const changeShape = z.object({
  id: z.string().min(1),
  at: isoTime,
  place,
  from: z.string(),
  to: z.string(),
  why: z.string().catch(''),
  start: z.literal(true).optional().catch(undefined),
  undoneAt: isoTime.optional(),
  verdict: verdictSchema.optional().catch(undefined),
})
const fits = (change: { place: Place; from: string; to: string }) =>
  standsAt(change.place, change.from) && standsAt(change.place, change.to)
const changeSchema = changeShape.refine(fits)
const monthChangeSchema = changeShape.omit({ id: true, why: true }).refine(fits)
const fixedSchema = z.object({
  id: z.string().min(1),
  at: isoTime,
  what: z.enum(FIXED_CHANGES),
  undoneAt: isoTime.optional(),
})
const spanSchema = z.object({ from: isoTime, to: isoTime })
const orderId = z.enum(ORDER_IDS)
const planSchema = z.object({
  at: isoTime,
  reason: z.enum(['weekly', 'dry', 'asked']),
  stuck: z.string(),
  cause: z.string(),
  week: z.string(),
  pick: z
    .string()
    .refine((value) => PLACES.some((one) => standsAt(one, value)))
    .nullable()
    .catch(null),
  order: z.object({ id: orderId, counts: z.string() }).nullable().catch(null),
  proposal: z.string().catch(''),
  fromCode: z.array(z.enum(['analysis', 'proposal', 'order'])).catch([]),
})
const lastRunSchema = z.object({
  at: isoTime,
  outcome: z.enum([
    'looked',
    'thought',
    'reviewed',
    'unread',
    'no_money',
    'ai_failed',
    'locked',
    'stopped',
    'off',
    'no_store',
  ] satisfies RunOutcome[]),
})

/** The entries that can be read; the others are left out. */
const readList = <T>(raw: unknown, schema: z.ZodType<unknown>): T[] =>
  (Array.isArray(raw) ? raw : []).flatMap((one) => {
    const parsed = schema.safeParse(one)
    return parsed.success ? [parsed.data as T] : []
  })
const readTime = (raw: unknown): string | null => isoTime.safeParse(raw).data ?? null

/**
 * A value that no longer exists becomes the first value of its place. Nothing kept yet: the first values, no changes.
 * The state of the first version knows three places only; the other three are at their first value.
 */
export function readState(raw: unknown): SalesState {
  const kept = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const cards = (kept.cards && typeof kept.cards === 'object' ? kept.cards : {}) as Partial<
    Record<Place, unknown>
  >
  return {
    v: 1,
    cards: Object.fromEntries(
      PLACES.map((one) => [one, standsAt(one, cards[one]) ? cards[one] : FIRST_VALUES[one]])
    ) as Values,
    startedAt: readTime(kept.startedAt),
    changes: readList<CardChange>(kept.changes, changeSchema),
    fixed: readList<FixedChange>(kept.fixed, fixedSchema),
    pauses: readList<Span>(kept.pauses, spanSchema),
    plan: (planSchema.safeParse(kept.plan).data as SalesPlan | undefined) ?? null,
    orders: readList(kept.orders, z.object({ at: isoTime, id: orderId })),
    ordersReadAt: readTime(kept.ordersReadAt),
    lastRun: lastRunSchema.safeParse(kept.lastRun).data ?? null,
  }
}

/** Every known name with a count; what is missing or damaged was not read. */
const readCounts = <K extends string>(names: readonly K[], raw: unknown): Record<K, Count> => {
  const kept = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<K, unknown>>
  return Object.fromEntries(
    names.map((name) => [name, count.safeParse(kept[name]).data ?? 'unread'])
  ) as Record<K, Count>
}
const readMonthCounts = (raw: unknown): MonthCounts => {
  const kept = (raw && typeof raw === 'object' ? raw : {}) as Record<string, never>
  const each = <K extends string, S extends string>(
    names: readonly K[],
    steps: readonly S[],
    of: Partial<Record<K, unknown>> | undefined
  ) =>
    Object.fromEntries(names.map((name) => [name, readCounts(steps, of?.[name])])) as Record<
      K,
      Record<S, Count>
    >
  return {
    products: each(SALES_PRODUCTS, SALES_STEPS, kept.products),
    site: readCounts(SITE_STEPS, kept.site),
    labels: each(LABELS, LABEL_STEPS, kept.labels),
  }
}
const monthSchema = z.object({
  month: z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/),
  at: isoTime,
  whole: z.boolean().catch(false),
  deadButtons: z.boolean().catch(false),
  counts: z.unknown().transform(readMonthCounts),
  changes: z.unknown().transform((raw) => readList(raw, monthChangeSchema)),
  fixed: z.unknown().transform((raw) => readList(raw, fixedSchema.omit({ id: true }))),
  goal: z.enum(POST_GOALS).catch(FIRST_VALUES.post_goal),
  why: z.string().catch(''),
  helped: z.string().catch(''),
  failed: z.string().catch(''),
  unclear: z.string().catch(''),
  order: z
    .object({ id: z.enum(MONTH_ORDER_IDS), counts: z.string() })
    .nullable()
    .catch(null),
  proposal: z.string().catch(''),
  fromCode: z.boolean().catch(false),
})

/** A visitor waits for this one. */
const SERVE_MS = 1_500

const NO_STORE: SalesStore = { mode: 'no_store', state: null, spentUsd: null }

/** Without a look at SALES_AI: 'on', 'stopped' or 'no_store'. */
async function read(now: Date, ms: number): Promise<SalesStore> {
  const { day, month } = spendKeys(now)
  const found = await soon(
    cacheGetManyResult<unknown>([SALES_KEYS.state, SALES_KEYS.stop, day, month]),
    ms
  )
  if (!found?.hit || !found.data) return NO_STORE
  const [state, stop, spentDay, spentMonth] = found.data
  const mode: SalesMode = stop === null || stop === undefined ? 'on' : 'stopped'
  const usd = (micro: unknown) => Math.max(0, Number(micro) || 0) / MICRO
  return {
    mode,
    state: readState(state),
    spentUsd: { day: usd(spentDay), month: usd(spentMonth) },
  }
}

export async function readSales(now: Date = new Date()): Promise<SalesStore> {
  const store = await read(now, REDIS_MS)
  return isSalesAiOff() ? { ...store, mode: 'off' } : store
}

/** What was chosen for each place, or null whenever the AI is not 'on'. Never throws. */
async function chosen(ms: number, now: Date = new Date()): Promise<Values | null> {
  if (isSalesAiOff()) return null
  try {
    const { mode, state } = await read(now, ms)
    return mode === 'on' && state ? state.cards : null
  } catch {
    return null
  }
}

/** What the free pages show now. Never throws; the first values whenever the AI is not 'on'. */
export async function servedCards(): Promise<ServedCards> {
  return servedOnPages((await chosen(SERVE_MS)) ?? FIRST_VALUES, isYearReportEnabled())
}

/**
 * Where the posts of the social day 'YYYY-MM-DD' lead. Never throws; 'goal_own' whenever the AI is not 'on'.
 * `visitorWaits`: for an address somebody has just opened.
 */
export async function postGoal(
  day: string,
  { visitorWaits = false }: { visitorWaits?: boolean } = {}
): Promise<PostGoal> {
  const values = (await chosen(visitorWaits ? SERVE_MS : REDIS_MS)) ?? FIRST_VALUES
  return goalServed(values.post_goal, day, isYearReportEnabled())
}

/** What the one example card of the social day shows. Never throws; 'ex_none' whenever the AI is not 'on'. */
export async function postExample(day: string): Promise<PostExample> {
  const values = (await chosen(REDIS_MS)) ?? FIRST_VALUES
  return exampleServed(values.post_example, day, isYearReportEnabled())
}

/**
 * May something go out without a tap of the owner? Only while the AI is switched on, nobody has pressed stop and both
 * could be read. Not known is no.
 */
export async function aiMayAct(now: Date = new Date()): Promise<boolean> {
  return (await chosen(REDIS_MS, now)) !== null
}

/** The note of a fixed change. null: never noted. 'unread': not known, so do nothing that depends on it. */
export async function fixedChange(
  what: FixedWhat,
  now: Date = new Date()
): Promise<FixedChange | null | 'unread'> {
  try {
    const { state } = await read(now, REDIS_MS)
    return state ? (state.fixed.find((one) => one.what === what) ?? null) : 'unread'
  } catch {
    return 'unread'
  }
}

/** The rows as they are kept. Anything there that is no list counts as unread, so that it is never written over. */
async function keptMonths(): Promise<unknown[] | 'unread'> {
  try {
    const found = await soon(cacheGetManyResult<unknown>([SALES_KEYS.months]), REDIS_MS)
    if (!found?.hit || !found.data) return 'unread'
    const rows = found.data[0] ?? []
    return Array.isArray(rows) ? rows : 'unread'
  } catch {
    return 'unread'
  }
}

/** The months that were looked at, newest first. Never throws. */
export async function readMonths(): Promise<MonthRow[] | 'unread'> {
  const rows = await keptMonths()
  return rows === 'unread' ? 'unread' : readList<MonthRow>(rows, monthSchema)
}

// ── Writing, one after the other ─────────────────────────────────────────────────────────────────────────────────

const LOCK_SECONDS = 15
const AUDIT_MS = 5_000
const LOCK_TRIES = 60
const LOCK_WAIT_MS = 150

interface Held {
  state: SalesState
  stopped: boolean
  /** false: Redis did not take it, or the lock was lost to somebody else. */
  save: (state: SalesState) => Promise<boolean>
  lock: { key: string; value: string }
}

const write = async (key: string, value: unknown, lock: Held['lock']) =>
  (await soon(cacheSetIfLocked(key, value, null, lock), REDIS_MS)) === true

/** `work` sees the newest state and nobody else writes until it is done. null: Redis does not answer. */
async function alone<T>(now: Date, work: (held: Held) => Promise<T>): Promise<T | null> {
  const lock = { key: SALES_KEYS.stateLock, value: randomUUID() }
  let got: boolean | null = false
  for (let tries = 0; tries < LOCK_TRIES && got === false; tries++) {
    if (tries > 0) await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_MS))
    got = await soon(cacheSetNx(lock.key, lock.value, LOCK_SECONDS), REDIS_MS)
  }
  if (!got) return null
  try {
    const { mode, state } = await read(now, REDIS_MS)
    if (!state) return null
    return await work({
      state,
      stopped: mode === 'stopped',
      save: (next) => write(SALES_KEYS.state, next, lock),
      lock,
    })
  } finally {
    await soon(cacheDelIfValue(lock.key, lock.value), REDIS_MS)
  }
}

/** What it describes is done already, so a database that hangs or fails only costs this line. */
async function audit(
  by: SalesActor,
  action: (typeof SALES_AUDIT)[keyof typeof SALES_AUDIT],
  place?: Place,
  metadata?: Record<string, string>
): Promise<void> {
  const line = logAdminAction({
    adminEmail: by.email,
    adminUserId: by.userId,
    action,
    targetType: place ? 'sales_card' : 'sales_ai',
    targetId: place,
    metadata,
  })
  if ((await soon(line, AUDIT_MS)) === null) logger.warn('[sales] no audit line', { action, place })
}

/** When it was stopped, so that a verdict knows about those days. */
async function stoppedSince(): Promise<string | null> {
  const found = await soon(cacheGetManyResult<unknown>([SALES_KEYS.stop]), REDIS_MS)
  const stop = found?.hit ? (found.data?.[0] as { at?: unknown } | null | undefined) : null
  return readTime(stop?.at)
}

/** false: Redis did not take it. */
export async function setStopped(
  stopped: boolean,
  by: SalesActor,
  now: Date = new Date()
): Promise<boolean> {
  const done = await alone(now, async ({ state, stopped: already, save, lock }) => {
    if (already === stopped) return true
    const since = stopped ? null : await stoppedSince()
    const taken = stopped
      ? await write(SALES_KEYS.stop, { at: now.toISOString() }, lock)
      : (await soon(cacheDel(SALES_KEYS.stop), REDIS_MS)) === true
    if (taken) {
      // It runs again either way; without this line a verdict only knows less.
      if (since !== null)
        await save({
          ...state,
          pauses: [{ from: since, to: now.toISOString() }, ...state.pauses].slice(0, MAX_PAUSES),
        })
      await audit(by, stopped ? SALES_AUDIT.stop : SALES_AUDIT.start)
    }
    return taken
  })
  return done === true
}

/**
 * Takes a change back, or a fixed change that can be taken back.
 * 'moved_on': the place no longer has the value of this change, so there is nothing to take back.
 */
export async function undoChange(
  id: string,
  by: SalesActor,
  now: Date = new Date()
): Promise<'done' | 'moved_on' | 'not_found' | 'no_store'> {
  const done = await alone(now, async ({ state, save }) => {
    const fixed = state.fixed.find((one) => one.id === id && UNDOABLE_FIXED.includes(one.what))
    if (fixed) return undoFixed(fixed, state, save, by, now)
    const change = state.changes.find((one) => one.id === id)
    if (!change) return 'not_found' as const
    const newest = state.changes.find((one) => one.place === change.place && !one.undoneAt)
    if (newest?.id !== id || state.cards[change.place] !== change.to) return 'moved_on' as const
    const saved = await save({
      ...state,
      cards: { ...state.cards, [change.place]: change.from },
      changes: state.changes.map((one) =>
        one.id === id ? { ...one, undoneAt: now.toISOString() } : one
      ),
    })
    if (!saved) return 'no_store' as const
    await audit(by, SALES_AUDIT.undo, change.place, {
      changeId: id,
      from: change.to,
      to: change.from,
    })
    return 'done' as const
  })
  return done ?? 'no_store'
}

async function undoFixed(
  fixed: FixedChange,
  state: SalesState,
  save: Held['save'],
  by: SalesActor,
  now: Date
): Promise<'done' | 'moved_on' | 'no_store'> {
  if (fixed.undoneAt) return 'moved_on'
  const saved = await save({
    ...state,
    fixed: state.fixed.map((one) =>
      one.id === fixed.id ? { ...one, undoneAt: now.toISOString() } : one
    ),
  })
  if (!saved) return 'no_store'
  await audit(by, SALES_AUDIT.undo, undefined, { changeId: fixed.id, what: fixed.what })
  return 'done'
}

/**
 * Notes once that the machine itself changed, so that no lever gets the credit for it. Call it every time the new
 * behaviour is at work; only the first call writes. Works while the AI is stopped, too, because it is a fact and not a
 * choice. false: not noted, call it again next time.
 */
export async function noteFixedChange(what: FixedWhat, now: Date = new Date()): Promise<boolean> {
  const known = await fixedChange(what, now)
  if (known === 'unread') return false
  if (known) return true
  const done = await alone(now, async ({ state, save }) => {
    if (state.fixed.some((one) => one.what === what)) return true
    const note: FixedChange = { id: randomUUID(), at: now.toISOString(), what }
    if (!(await save({ ...state, fixed: [note, ...state.fixed] }))) return false
    await audit(AI_ACTOR, SALES_AUDIT.fixed, undefined, { changeId: note.id, what })
    return true
  })
  return done === true
}

/** Why it starts with these values. The page shows it after the day on which the AI began. */
const START_WHY: Partial<Record<Place, string>> = {
  calendar: '캘린더를 보는 사람에게 2027도 보여 주려고요.',
  post_goal: '글이 세 곳으로 흩어져 있어서요.',
  post_example: '우리가 파는 것을 보여 주는 글이 없어서요.',
  year_top: '값이 아래에 숨어 있어서요.',
}

/**
 * Writes what we start with, once. A place that somebody has changed before keeps its value. Each start value is a line
 * in the list of changes, so it can be taken back with a tap, but it does not use up the day or the week.
 */
export async function writeStartValues(
  now: Date = new Date()
): Promise<'written' | 'already' | 'not_now' | 'no_store'> {
  const done = await alone(now, async ({ state, stopped, save }) => {
    if (state.startedAt !== null) return 'already' as const
    if (stopped || isSalesAiOff()) return 'not_now' as const
    const starts = PLACES.filter(
      (one) =>
        START_VALUES[one] !== FIRST_VALUES[one] &&
        state.cards[one] === FIRST_VALUES[one] &&
        !state.changes.some((change) => change.place === one)
    ).map(
      (one): CardChange => ({
        id: randomUUID(),
        at: now.toISOString(),
        place: one,
        from: FIRST_VALUES[one],
        to: START_VALUES[one],
        why: START_WHY[one] ?? '',
        start: true,
      })
    )
    const saved = await save({
      ...state,
      startedAt: now.toISOString(),
      cards: {
        ...state.cards,
        ...Object.fromEntries(starts.map((change) => [change.place, change.to])),
      },
      changes: [...starts, ...state.changes].slice(0, MAX_CHANGES),
    })
    if (!saved) return 'no_store' as const
    for (const change of starts)
      await audit(AI_ACTOR, SALES_AUDIT.change, change.place, {
        changeId: change.id,
        from: change.from,
        to: change.to,
        start: 'yes',
      })
    return 'written' as const
  })
  return done ?? 'no_store'
}

/**
 * Keeps the verdict about a change. 'fewer' puts the old value back by itself, and the worse one is never offered again.
 * 'moved_on': somebody judged it, took it back or stopped the AI in the meantime, so nothing is written.
 */
export async function saveVerdict(
  id: string,
  verdict: ChangeVerdict,
  now: Date = new Date()
): Promise<'kept' | 'put_back' | 'moved_on' | 'no_store'> {
  const done = await alone(now, async ({ state, stopped, save }) => {
    const change = state.changes.find((one) => one.id === id)
    if (stopped || isSalesAiOff() || !change || change.verdict || change.undoneAt)
      return 'moved_on' as const
    const back =
      verdict.is === 'fewer' && state.cards[change.place] === change.to
        ? backTo(change, state.changes, now)
        : null
    const saved = await save({
      ...state,
      cards: back === null ? state.cards : { ...state.cards, [change.place]: back },
      changes: state.changes.map((one) =>
        one.id === id
          ? { ...one, verdict, ...(back === null ? {} : { undoneAt: now.toISOString() }) }
          : one
      ),
    })
    if (!saved) return 'no_store' as const
    if (back === null) return 'kept' as const
    await audit(AI_ACTOR, SALES_AUDIT.undo, change.place, {
      changeId: id,
      from: change.to,
      to: back,
      verdict: verdict.is,
    })
    return 'put_back' as const
  })
  return done ?? 'no_store'
}

/**
 * What stood there before the change. Where that cannot be served any more (the 2027 page is over or not on sale), the
 * first value; and where that one did worse or was taken back itself, what is served instead of the old one.
 */
function backTo(
  { place, from, to }: CardChange,
  changes: readonly CardChange[],
  now: Date
): ValueId {
  const served = servedValue(place, from, socialDayKey(now), isYearReportEnabled())
  if (served === from) return from
  const first = FIRST_VALUES[place]
  const bad = changes.some(
    (one) =>
      one.place === place && one.to === first && (one.undoneAt || one.verdict?.is === 'fewer')
  )
  return (bad || first === to) && served !== to ? served : first
}

/** It looks once a day. Longer than this without a look, and the switch was off or the store away. */
const SILENT_MS = 30 * 3_600_000

/**
 * In the days without a run visitors saw the first values, so no verdict may count them for a change. The stop button
 * notes its own days (setStopped).
 */
export async function noteSilence(now: Date): Promise<void> {
  await alone(now, async ({ state, save }) => {
    const last = state.lastRun?.at
    if (!last || now.getTime() - Date.parse(last) <= SILENT_MS) return
    if (state.pauses.some(({ to }) => Date.parse(to) > Date.parse(last))) return
    const pauses = [{ from: last, to: now.toISOString() }, ...state.pauses].slice(0, MAX_PAUSES)
    await save({ ...state, pauses })
  })
}

/** The line "last looked at", when there is no plan to keep. */
export async function saveLastRun(outcome: RunOutcome, now: Date): Promise<boolean> {
  const done = await alone(now, ({ state, save }) =>
    save({ ...state, lastRun: { at: now.toISOString(), outcome } })
  )
  return done === true
}

export interface NewPlan {
  plan: Omit<SalesPlan, 'pick'>
  pick: { place: Place; card: ValueId; why: string } | null
}

/** The change for a pick, or null when the limits, the stop button or the switch say no by now. */
function changeFor(
  pick: NewPlan['pick'],
  review: Review,
  { state, stopped }: Pick<Held, 'state' | 'stopped'>,
  now: Date,
  yearOnSale: boolean,
  report: LimitsReport
): CardChange | null {
  if (pick === null || stopped || isSalesAiOff()) return null
  const still = allowedCards(state, now, yearOnSale, report, review).some(
    (one) => one.place === pick.place && one.card === pick.card
  )
  return still
    ? {
        id: randomUUID(),
        at: now.toISOString(),
        place: pick.place,
        from: state.cards[pick.place],
        to: pick.card,
        why: pick.why,
      }
    : null
}

const taken = (state: SalesState, change: CardChange | null): SalesState =>
  change
    ? {
        ...state,
        cards: { ...state.cards, [change.place]: change.to },
        changes: [change, ...state.changes].slice(0, MAX_CHANGES),
      }
    : state

async function saidChange(pick: NewPlan['pick'], change: CardChange | null): Promise<void> {
  if (pick && !change) logger.info('[sales] pick not taken: the limits or the switch changed')
  if (change)
    await audit(AI_ACTOR, SALES_AUDIT.change, change.place, {
      changeId: change.id,
      from: change.from,
      to: change.to,
    })
}

/**
 * Keeps the plan and, if the limits still allow it, takes the picked value. Both are checked against the state of this
 * moment: while the AI was thinking, somebody may have stopped it, taken a change back or pressed the button again.
 */
export async function savePlan(
  { plan, pick }: NewPlan,
  now: Date,
  yearOnSale: boolean,
  report: LimitsReport
): Promise<boolean> {
  const done = await alone(now, async (held) => {
    const { state, save } = held
    const change = changeFor(pick, 'week', held, now, yearOnSale, report)
    const saved = await save({
      ...taken(state, change),
      plan: { ...plan, pick: change?.to ?? null },
      orders: plan.order
        ? [{ at: now.toISOString(), id: plan.order.id }, ...state.orders].slice(0, MAX_ORDERS)
        : state.orders,
      lastRun: { at: now.toISOString(), outcome: 'thought' },
    })
    if (!saved) return false
    await saidChange(pick, change)
    return true
  })
  return done === true
}

export interface NewMonth {
  /** `goal` is written here: what stands there after the pick. */
  row: Omit<MonthRow, 'goal'>
  pick: { card: PostGoal; why: string } | null
}

/**
 * Keeps the look at a month for good and, if the limits still allow it, takes the new direction.
 * 'already': there is a row of this month, so nothing is written.
 */
export async function saveMonth(
  { row, pick }: NewMonth,
  now: Date,
  yearOnSale: boolean,
  report: LimitsReport
): Promise<'saved' | 'already' | 'no_store'> {
  const done = await alone(now, async (held) => {
    const { state, save, lock } = held
    const rows = await keptMonths()
    if (rows === 'unread') return 'no_store' as const
    if (rows.some((one) => (one as Partial<MonthRow> | null)?.month === row.month))
      return 'already' as const
    const goal = pick && { place: 'post_goal' as const, ...pick }
    const change = changeFor(goal, 'month', held, now, yearOnSale, report)
    const next = taken(state, change)
    // The direction first: a row without its change would be wrong for good, a missing row is written tomorrow.
    const saved = await save({ ...next, lastRun: { at: now.toISOString(), outcome: 'reviewed' } })
    if (!saved) return 'no_store' as const
    await saidChange(goal, change)
    // The older rows go back as they were found, also one that this version cannot read.
    const kept = [{ ...row, goal: next.cards.post_goal } satisfies MonthRow, ...rows]
    return (await write(SALES_KEYS.months, kept, lock)) ? ('saved' as const) : ('no_store' as const)
  })
  return done ?? 'no_store'
}
