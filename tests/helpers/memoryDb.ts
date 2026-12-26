// A small database that lives in memory, for tests that run real money code
// (consumeCredits, refundCreditsOnce, the idempotency store) without Postgres.
// It knows unique keys, relative updates and a rollback of $transaction; every
// table is an array of rows in `t`. Made-up people only.
//
//   vi.mock('@/lib/db/prisma', () => ({ prisma: memoryPrisma, Prisma: {} }))
//   beforeEach(() => resetMemoryDb())

type Row = Record<string, any>

const UNIQUE: Record<string, string[]> = {
  userCredits: ['userId'],
  bonusCreditPurchase: ['id'],
  creditTransaction: ['id'],
  requestIdempotencyLog: ['scopedKey'],
  counselorChatSession: ['id'],
}

const isObj = (v: unknown): v is Row =>
  typeof v === 'object' && v !== null && !(v instanceof Date) && !Array.isArray(v)
const num = (v: any) => (v instanceof Date ? v.getTime() : v)

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([k, cond]) => {
    if (cond === undefined) return true
    if (k === 'OR') return (cond as Row[]).some((c) => matches(row, c))
    if (k === 'AND') return (cond as Row[]).every((c) => matches(row, c))
    const val = row[k] === undefined ? null : row[k]
    if (!isObj(cond)) return num(val) === num(cond)
    return Object.entries(cond).every(([op, x]) => {
      if (op === 'gt') return val !== null && num(val) > num(x)
      if (op === 'gte') return val !== null && num(val) >= num(x)
      if (op === 'lt') return val !== null && num(val) < num(x)
      if (op === 'lte') return val !== null && num(val) <= num(x)
      if (op === 'in') return (x as any[]).includes(val)
      if (op === 'not') return num(val) !== num(x)
      if (op === 'equals') return num(val) === num(x)
      throw new Error(`memory db: operator ${op} is not known`)
    })
  })
}

function apply(row: Row, data: Row): void {
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue
    if (isObj(v) && 'increment' in v) row[k] = (row[k] ?? 0) + v.increment
    else if (isObj(v) && 'decrement' in v) row[k] = (row[k] ?? 0) - v.decrement
    else row[k] = v
  }
}

const dbError = (code: string, message: string) => Object.assign(new Error(message), { code })

export function makeMemoryDb() {
  const t: Record<string, Row[]> = {}
  /**
   * "table.method" → how many of the next calls fail like an unreachable database.
   * "$transaction.reply" → everything is written, only the reply is lost.
   */
  const fail: Record<string, number> = {}
  let n = 0

  const table = (name: string) => {
    t[name] ??= []
    const guard = (method: string) => {
      const key = `${name}.${method}`
      if (fail[key] > 0) {
        fail[key]--
        throw dbError('P1001', 'database not reachable (made up)')
      }
    }
    const find = (where: Row = {}, orderBy?: Row) => {
      const rows = t[name].filter((r) => matches(r, where))
      if (orderBy) {
        const [[k, dir]] = Object.entries(Array.isArray(orderBy) ? orderBy[0] : orderBy)
        rows.sort((a, b) => (num(a[k]) - num(b[k])) * (dir === 'desc' ? -1 : 1))
      }
      return rows
    }
    const api = {
      async findUnique(a: Row) {
        guard('findUnique')
        const r = find(a.where)[0]
        return r ? { ...r } : null
      },
      async findFirst(a: Row) {
        guard('findFirst')
        const r = find(a.where, a.orderBy)[0]
        return r ? { ...r } : null
      },
      async findMany(a: Row = {}) {
        guard('findMany')
        const rows = find(a.where, a.orderBy).map((r) => ({ ...r }))
        return a.take ? rows.slice(0, a.take) : rows
      },
      async create(a: Row) {
        guard('create')
        const row: Row = { id: `${name}-${++n}`, createdAt: new Date(), ...a.data }
        for (const u of UNIQUE[name] ?? []) {
          if (row[u] != null && t[name].some((r) => r[u] === row[u])) {
            throw dbError('P2002', 'Unique constraint failed')
          }
        }
        t[name].push(row)
        return { ...row }
      },
      async update(a: Row) {
        guard('update')
        const r = find(a.where)[0]
        if (!r) throw dbError('P2025', 'Record to update not found')
        apply(r, a.data)
        return { ...r }
      },
      async updateMany(a: Row) {
        guard('updateMany')
        const rows = find(a.where)
        rows.forEach((r) => apply(r, a.data))
        return { count: rows.length }
      },
      async upsert(a: Row) {
        guard('upsert')
        const r = find(a.where)[0]
        if (!r) return api.create({ data: a.create })
        apply(r, a.update)
        return { ...r }
      },
      async delete(a: Row) {
        guard('delete')
        const r = find(a.where)[0]
        if (!r) throw dbError('P2025', 'Record to delete not found')
        t[name] = t[name].filter((x) => x !== r)
        return { ...r }
      },
      async deleteMany(a: Row = {}) {
        guard('deleteMany')
        const rows = find(a.where)
        t[name] = t[name].filter((x) => !rows.includes(x))
        return { count: rows.length }
      },
      async count(a: Row = {}) {
        guard('count')
        return find(a.where).length
      },
    }
    return api
  }

  const tables: Record<string, ReturnType<typeof table>> = {}
  const db: any = new Proxy(
    {},
    {
      get(_o, prop: string) {
        if (prop === 'then') return undefined
        if (prop === '$transaction') {
          return async (fn: any) => {
            if (typeof fn !== 'function') return Promise.all(fn)
            const before = structuredClone(t)
            let result: unknown
            try {
              result = await fn(db)
            } catch (err) {
              for (const k of Object.keys(t)) t[k] = before[k] ?? []
              throw err
            }
            if (fail['$transaction.reply'] > 0) {
              fail['$transaction.reply']--
              throw dbError('P1001', 'database not reachable (made up)')
            }
            return result
          }
        }
        return (tables[prop] ??= table(prop))
      },
    }
  )
  return { db, t, fail }
}

export type MemoryDb = ReturnType<typeof makeMemoryDb>

let current = makeMemoryDb()

/** The database of this test. */
export const memoryDb = (): MemoryDb => current
export function resetMemoryDb(): MemoryDb {
  current = makeMemoryDb()
  return current
}

/** Stands in for `prisma`; always reads the database of the running test. */
export const memoryPrisma: any = new Proxy({}, { get: (_o, p: string) => current.db[p] })

/** One made-up member with bought credits in one lot. */
export function seedMember(userId: string, credits: number): void {
  const { t } = current
  t.userCredits = [
    ...(t.userCredits ?? []),
    { userId, plan: 'free', bonusCredits: credits, totalBonusReceived: credits },
  ]
  t.bonusCreditPurchase = [
    ...(t.bonusCreditPurchase ?? []),
    {
      id: `lot-${userId}`,
      userId,
      amount: credits,
      remaining: credits,
      expired: false,
      source: 'purchase',
      expiresAt: new Date(Date.now() + 80 * 864e5),
      createdAt: new Date(Date.now() - 864e5),
    },
  ]
}
