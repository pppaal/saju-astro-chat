// What the sales AI keeps in Redis: the card at each place, every change, the last plan and the stop switch.
//
// The state is one value and is only written under one lock, without expiry, so the cards and the list of changes always
// agree. While Redis does not answer, nothing is changed and the free pages show the first cards.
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
import { logger } from '@/lib/logger'
import { allowedCards } from './allowed'
import { REDIS_MS, soon } from './soon'
import { MICRO, spendKeys } from './spend'
import {
  AI_ACTOR,
  CARDS_AT,
  CARD_PLACES,
  FIRST_CARDS,
  MAX_CHANGES,
  SALES_AUDIT,
  SALES_KEYS,
  type CardChange,
  type CardChoice,
  type CardId,
  type CardPlace,
  type RunOutcome,
  type SalesActor,
  type SalesMode,
  type SalesPlan,
  type SalesReport,
  type SalesState,
  type SalesStore,
} from './types'

/** SALES_AI=off stops thinking and changing. Counting and the admin page keep working. */
function isSalesAiOff(): boolean {
  return ['off', 'false', '0'].includes((process.env.SALES_AI ?? '').trim().toLowerCase())
}

// ── Reading what is kept, piece by piece, so that one damaged part does not take the rest with it ────────────────

const standsAt = (place: CardPlace, card: unknown): card is CardId =>
  (CARDS_AT[place] as readonly unknown[]).includes(card)

const isoTime = z.string().refine((value) => Number.isFinite(Date.parse(value)))
const changeSchema = z
  .object({
    id: z.string().min(1),
    at: isoTime,
    place: z.enum(CARD_PLACES as [CardPlace, ...CardPlace[]]),
    from: z.string(),
    to: z.string(),
    why: z.string().catch(''),
    undoneAt: isoTime.optional(),
  })
  .refine((change) => standsAt(change.place, change.from) && standsAt(change.place, change.to))
const planSchema = z.object({
  at: isoTime,
  reason: z.enum(['weekly', 'dry', 'asked']),
  stuck: z.string(),
  cause: z.string(),
  week: z.string(),
  pick: z
    .string()
    .refine((card) => CARD_PLACES.some((place) => standsAt(place, card)))
    .nullable()
    .catch(null),
  proposal: z.string(),
  fromCode: z.array(z.enum(['analysis', 'proposal'])).catch([]),
})
const lastRunSchema = z.object({
  at: isoTime,
  outcome: z.enum([
    'looked',
    'thought',
    'unread',
    'no_money',
    'ai_failed',
    'locked',
    'stopped',
    'off',
    'no_store',
  ] satisfies RunOutcome[]),
})

/** An id that no longer exists becomes the first card of its place. Nothing kept yet: the first cards, no changes. */
export function readState(raw: unknown): SalesState {
  const kept = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const cards = (kept.cards && typeof kept.cards === 'object' ? kept.cards : {}) as Partial<
    Record<CardPlace, unknown>
  >
  const changes = (Array.isArray(kept.changes) ? kept.changes : []).flatMap((change) => {
    const parsed = changeSchema.safeParse(change)
    return parsed.success ? [parsed.data as CardChange] : []
  })
  return {
    v: 1,
    cards: Object.fromEntries(
      CARD_PLACES.map((place) => [
        place,
        standsAt(place, cards[place]) ? cards[place] : FIRST_CARDS[place],
      ])
    ) as CardChoice,
    changes,
    plan: (planSchema.safeParse(kept.plan).data as SalesPlan | undefined) ?? null,
    lastRun: lastRunSchema.safeParse(kept.lastRun).data ?? null,
  }
}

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

/** What the free pages show now. Never throws; FIRST_CARDS whenever the AI is not 'on'. */
export async function servedCards(): Promise<CardChoice> {
  if (isSalesAiOff()) return FIRST_CARDS
  try {
    const { mode, state } = await read(new Date(), SERVE_MS)
    return mode === 'on' && state ? state.cards : FIRST_CARDS
  } catch {
    return FIRST_CARDS
  }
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
  place?: CardPlace,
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

/** false: Redis did not take it. */
export async function setStopped(
  stopped: boolean,
  by: SalesActor,
  now: Date = new Date()
): Promise<boolean> {
  const done = await alone(now, async ({ stopped: already, lock }) => {
    if (already === stopped) return true
    const taken = stopped
      ? await write(SALES_KEYS.stop, { at: now.toISOString() }, lock)
      : (await soon(cacheDel(SALES_KEYS.stop), REDIS_MS)) === true
    if (taken) await audit(by, stopped ? SALES_AUDIT.stop : SALES_AUDIT.start)
    return taken
  })
  return done === true
}

/** 'moved_on': the place no longer shows the card of this change, so there is nothing to take back. */
export async function undoChange(
  id: string,
  by: SalesActor,
  now: Date = new Date()
): Promise<'done' | 'moved_on' | 'not_found' | 'no_store'> {
  const done = await alone(now, async ({ state, save }) => {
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

/** The line "last looked at", when there is no plan to keep. */
export async function saveLastRun(outcome: RunOutcome, now: Date): Promise<boolean> {
  const done = await alone(now, ({ state, save }) =>
    save({ ...state, lastRun: { at: now.toISOString(), outcome } })
  )
  return done === true
}

export interface NewPlan {
  plan: Omit<SalesPlan, 'pick'>
  pick: { place: CardPlace; card: CardId; why: string } | null
}

/**
 * Keeps the plan and, if the limits still allow it, takes the picked card. Both are checked against the state of this
 * moment: while the AI was thinking, somebody may have stopped it, taken a change back or pressed the button again.
 */
export async function savePlan(
  { plan, pick }: NewPlan,
  now: Date,
  yearOnSale: boolean,
  report: Pick<SalesReport, 'cards'>
): Promise<boolean> {
  const done = await alone(now, async ({ state, stopped, save }) => {
    const still =
      pick !== null &&
      !stopped &&
      !isSalesAiOff() &&
      allowedCards(state, now, yearOnSale, report).some(
        ({ place, card }) => place === pick.place && card === pick.card
      )
    const change: CardChange | null = still
      ? {
          id: randomUUID(),
          at: now.toISOString(),
          place: pick.place,
          from: state.cards[pick.place],
          to: pick.card,
          why: pick.why,
        }
      : null
    const saved = await save({
      v: 1,
      cards: change ? { ...state.cards, [change.place]: change.to } : state.cards,
      changes: change ? [change, ...state.changes].slice(0, MAX_CHANGES) : state.changes,
      plan: { ...plan, pick: change?.to ?? null },
      lastRun: { at: now.toISOString(), outcome: 'thought' },
    })
    if (!saved) return false
    if (pick && !change) logger.info('[sales] pick not taken: the limits or the switch changed')
    if (change)
      await audit(AI_ACTOR, SALES_AUDIT.change, change.place, {
        changeId: change.id,
        from: change.from,
        to: change.to,
      })
    return true
  })
  return done === true
}
