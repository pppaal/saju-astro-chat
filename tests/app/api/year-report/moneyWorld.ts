/**
 * Money, keys and rows in memory, with faults to switch on. The route and its middleware stay real.
 * Same behaviour as the fakes in route.test.ts, which stays as it was before the new report.
 */
type Status = 'pending' | 'generating' | 'completed' | 'failed'
export interface Row {
  id: string
  userId: string
  year: number
  inputHash: string
  locale: string
  birthSnapshot: unknown
  content: string
  status: Status
  chargedCredits: number
  failReason: string | null
  idempotencyKey: string | null
  createdAt: Date
  completedAt: Date | null
  refundedAt: Date | null
}

const start = () => ({
  session: { user: { id: 'user-A' } } as { user: { id: string } } | null,
  balance: 100,
  /** Every charge and every refund that really happened. */
  consumes: [] as number[],
  refunds: [] as string[],
  refundMarks: new Set<string>(),
  /** What the credit ledger says per report. */
  ledger: new Map<string, number>(),
  /** A charge whose COMMIT lands after the answer was lost. */
  landing: [] as Array<() => void>,
  claims: new Set<string>(),
  released: [] as string[],
  rows: [] as Row[],
  fault: {
    charge: null as null | 'afterCommit' | 'beforeCommit' | 'lateCommit',
    ledger: false,
    refundOnce: false,
    markGenerating: null as null | 'throw' | 'false',
    markCompleted: null as null | 'once' | 'always' | 'afterCommit' | 'settledMeanwhile',
    markFailed: null as null | 'once' | 'always',
  },
  /** While set, saving waits: the report is "being made". */
  saveGate: null as null | Promise<void>,
})
export const world = start()
export const resetWorld = (balance: number) => Object.assign(world, start(), { balance })

const alive = (r: Row) => r.status !== 'failed'
const making = (r: Row) => r.status === 'pending' || r.status === 'generating'
const same = (userId: string, year: number, inputHash: string) => (r: Row) =>
  r.userId === userId && r.year === year && r.inputHash === inputHash

export const credits = {
  canUseCredits: async (_u: string, _t: string, amount: number) =>
    world.balance >= amount
      ? { allowed: true, remaining: world.balance - amount }
      : { allowed: false, reason: 'no_credits', remaining: world.balance },
  consumeCredits: async (_u: string, _t: string, amount: number, act: { activityRef: string }) => {
    const take = () => {
      world.balance -= amount
      world.consumes.push(amount)
      world.ledger.set(act.activityRef, (world.ledger.get(act.activityRef) ?? 0) + amount)
    }
    const { charge } = world.fault
    if (charge === 'beforeCommit') throw new Error('connection reset')
    if (charge === 'lateCommit') {
      world.landing.push(take)
      throw new Error('socket closed during COMMIT')
    }
    if (world.balance < amount) return { success: false, error: 'no' }
    take()
    if (charge === 'afterCommit') throw new Error('commit answer lost')
    return { success: true, chargedAs: 'reading' }
  },
}

export const refunds = {
  refundCreditsOnce: async (key: string, { amount }: { amount: number }) => {
    if (world.fault.refundOnce) {
      world.fault.refundOnce = false
      throw new Error('ledger down')
    }
    if (world.refundMarks.has(key)) return false
    world.refundMarks.add(key)
    world.balance += amount
    world.refunds.push(key)
    return true
  },
}

export const idempotency = {
  createIdempotencyStore: (route: string) => ({
    keyFor: (req: Request, owner: string, tag?: string) => {
      const raw = req.headers.get('x-idempotency-key')?.trim()
      return raw ? `${route}:${owner}:${raw}${tag ? `:${tag}` : ''}` : null
    },
    claim: async (k: string) => !world.claims.has(k) && !!world.claims.add(k),
    release: async (k: string) => {
      world.claims.delete(k)
      world.released.push(k)
    },
  }),
  idemContentTag: (t: string) => `tag-${t.slice(0, 8)}`,
}

export const store = {
  hashIdempotencyKey: (k: string) => `h(${k})`,
  findCompletedForInput: async (u: string, y: number, h: string) =>
    world.rows.filter(same(u, y, h)).find((r) => r.status === 'completed') ?? null,
  findInFlightForInput: async (u: string, y: number, h: string) =>
    world.rows.filter(same(u, y, h)).find(making) ?? null,
  findByIdempotencyKey: async (h: string) => world.rows.find((r) => r.idempotencyKey === h) ?? null,
  findStaleGenerating: async (olderThan: Date, { userId }: { userId?: string } = {}) =>
    world.rows.filter(
      (r) => making(r) && r.createdAt < olderThan && (!userId || r.userId === userId)
    ),
  findUnrefundedFailed: async (olderThan: Date, { userId }: { userId?: string } = {}) =>
    world.rows.filter(
      (r) =>
        !alive(r) &&
        !r.refundedAt &&
        r.chargedCredits > 0 &&
        r.createdAt < olderThan &&
        (!userId || r.userId === userId)
    ),
  createPending: async ({
    idempotencyKeyHash,
    ...input
  }: Pick<Row, 'userId' | 'year' | 'inputHash' | 'locale' | 'birthSnapshot'> & {
    idempotencyKeyHash: string
  }) => {
    const twin = same(input.userId, input.year, input.inputHash)
    // Both locks of the database: one row per key, one living row per birth.
    if (world.rows.some((r) => r.idempotencyKey === idempotencyKeyHash || (twin(r) && alive(r))))
      return { duplicate: true }
    const record: Row = {
      ...input,
      id: `yr_${world.rows.length + 1}`,
      content: '',
      status: 'pending',
      chargedCredits: 0,
      failReason: null,
      idempotencyKey: idempotencyKeyHash,
      createdAt: new Date(),
      completedAt: null,
      refundedAt: null,
    }
    world.rows.push(record)
    return { record }
  },
  deletePending: async (id: string) => {
    world.rows = world.rows.filter((r) => r.id !== id || r.status !== 'pending')
  },
  markGenerating: async (id: string, chargedCredits: number) => {
    if (world.fault.markGenerating === 'throw') throw new Error('db blip')
    const r = world.rows.find((x) => x.id === id && x.status === 'pending')
    if (!r || world.fault.markGenerating === 'false') return false
    Object.assign(r, { status: 'generating', chargedCredits })
    return true
  },
  markCompleted: async (id: string, content: string, completedAt: Date) => {
    await world.saveGate
    const { markCompleted } = world.fault
    if (markCompleted !== 'always') world.fault.markCompleted = null
    const r = world.rows.find((x) => x.id === id && x.status === 'generating')
    if (r && markCompleted === 'afterCommit')
      Object.assign(r, { status: 'completed', content, completedAt })
    if (r && markCompleted === 'settledMeanwhile')
      Object.assign(r, { status: 'failed', failReason: 'stale', idempotencyKey: null })
    if (markCompleted) throw new Error('db blip')
    if (!r) return false
    Object.assign(r, { status: 'completed', content, completedAt })
    return true
  },
  markFailed: async (id: string, failReason: string, refundedAt?: Date, charged?: number) => {
    const { markFailed } = world.fault
    if (markFailed === 'once') world.fault.markFailed = null
    if (markFailed) throw new Error('db blip')
    const r = world.rows.find((x) => x.id === id && making(x))
    if (!r) return false
    Object.assign(r, { status: 'failed', failReason, idempotencyKey: null })
    if (refundedAt) r.refundedAt = refundedAt
    if (charged) r.chargedCredits = charged
    return true
  },
  findChargedCredits: async (_u: string, id: string) => {
    if (world.fault.ledger) throw new Error('ledger read failed')
    return world.ledger.get(id) ?? 0
  },
  claimRefundRetry: async (id: string, now: Date) => {
    const r = world.rows.find(
      (x) => x.id === id && !alive(x) && !x.refundedAt && x.chargedCredits > 0
    )
    if (r) r.refundedAt = now
    return !!r
  },
  releaseRefundLock: async (id: string, lockedAt: Date) => {
    const r = world.rows.find((x) => x.id === id && x.refundedAt === lockedAt)
    if (r) r.refundedAt = null
  },
}
