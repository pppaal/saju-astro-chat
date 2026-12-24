/**
 * Stores in memory for the account deletion tests: photo folder (Blob), Redis and the tables
 * that hold a member number. Made-up people only — nothing leaves the test process.
 */

export type Row = Record<string, unknown>

/** Photo store — pathname to address. `away` makes every call fail. */
export class FakeBlob {
  files = new Map<string, string>()
  away = false
  pageSize = 2

  private check() {
    if (this.away) throw new Error('blob store away')
  }

  add(pathname: string): string {
    const url = `https://made-up-store.public.blob.vercel-storage.com/${pathname}`
    this.files.set(pathname, url)
    return url
  }

  put = async (pathname: string) => {
    this.check()
    const stored = pathname.replace(/\.(\w+)$/, `-rnd${this.files.size}.$1`)
    return { url: this.add(stored), pathname: stored }
  }

  list = async (opts: { prefix?: string; cursor?: string; limit?: number; mode?: string } = {}) => {
    this.check()
    const all = [...this.files.keys()].filter((p) => p.startsWith(opts.prefix ?? '')).sort()
    if (opts.mode === 'folded') {
      const base = opts.prefix ?? ''
      const folders = [
        ...new Set(
          all
            .map((p) => p.slice(base.length))
            .filter((rest) => rest.includes('/'))
            .map((rest) => `${base}${rest.split('/')[0]}/`)
        ),
      ]
      return { blobs: [], folders, hasMore: false, cursor: undefined }
    }
    const start = opts.cursor ? Number(opts.cursor) : 0
    const page = all.slice(start, start + this.pageSize)
    const next = start + this.pageSize
    const hasMore = next < all.length
    return {
      blobs: page.map((pathname) => ({ pathname, url: this.files.get(pathname)! })),
      hasMore,
      cursor: hasMore ? String(next) : undefined,
    }
  }

  del = async (target: string | string[]) => {
    this.check()
    for (const t of Array.isArray(target) ? target : [target]) {
      for (const [pathname, url] of this.files) {
        if (pathname === t || url === t) this.files.delete(pathname)
      }
    }
  }
}

/** Redis over REST, reduced to what the cache module calls. */
export class FakeRedis {
  data = new Map<string, unknown>()
  away = false

  private check() {
    if (this.away) throw new Error('redis away')
  }

  get = async (key: string) => {
    this.check()
    const v = this.data.get(key)
    if (typeof v !== 'string') return v ?? null
    try {
      return JSON.parse(v)
    } catch {
      return v
    }
  }

  set = async (key: string, value: unknown) => {
    this.check()
    this.data.set(key, value)
    return 'OK'
  }

  del = async (...keys: string[]) => {
    this.check()
    return keys.filter((k) => this.data.delete(k)).length
  }

  /** Returns every key twice, spread over two pages — SCAN may repeat keys. */
  scan = async (cursor: string | number, opts: { match?: string } = {}) => {
    this.check()
    const source = (opts.match ?? '*').replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
    const hits = [...this.data.keys()].filter((k) => new RegExp(`^${source}$`).test(k))
    return String(cursor) === '0' ? ['7', hits] : ['0', hits]
  }
}

/** `where` of the queries used here: equality, not, contains, startsWith, in, gt, AND over keys. */
function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([field, want]) => {
    if (field === 'NOT') return !matches(row, want as Row)
    if (want === undefined) return true
    if (want !== null && typeof want === 'object') {
      const w = want as {
        not?: unknown
        contains?: string
        startsWith?: string
        in?: unknown[]
        gt?: number
      }
      if (w.gt !== undefined && !(Number(row[field]) > w.gt)) return false
      if ('not' in w && row[field] === w.not) return false
      if (w.contains !== undefined && !String(row[field] ?? '').includes(w.contains)) return false
      if (w.startsWith !== undefined && !String(row[field] ?? '').startsWith(w.startsWith))
        return false
      if (w.in !== undefined && !w.in.includes(row[field])) return false
      return true
    }
    return (row[field] ?? null) === want
  })
}

/** Tables whose rows go with the member in the database itself (savedPerson has no such relation). */
const CASCADE = ['userProfile', 'counselorChatSession', 'tarotReading', 'pushSubscription']

export class FakeDb {
  tables: Record<string, Row[]> = {}
  /** The next call with this name (`model.method`) fails. */
  failOn: string | null = null
  /** Calls with this name are refused with this database code. */
  refuse: { name: string; code: string } | null = null
  /** Tables this database does not have. */
  missing = new Set<string>()
  /** Runs once right before the member row goes — for things that happen in the middle. */
  beforeUserDelete: (() => void | Promise<void>) | null = null

  rows(name: string): Row[] {
    return (this.tables[name] ??= [])
  }

  private model(name: string) {
    const guard = (method: string) => {
      if (this.failOn === `${name}.${method}`) throw new Error('database away')
      if (this.refuse?.name === `${name}.${method}`) {
        throw Object.assign(new Error('refused'), { code: this.refuse.code })
      }
      if (this.missing.has(name)) {
        throw Object.assign(new Error(`The table ${name} does not exist`), { code: 'P2021' })
      }
    }
    const remove = async (where: Row) => {
      if (name === 'user' && this.beforeUserDelete) {
        const run = this.beforeUserDelete
        this.beforeUserDelete = null
        await run()
      }
      const gone = this.rows(name).filter((r) => matches(r, where))
      this.tables[name] = this.rows(name).filter((r) => !gone.includes(r))
      if (name === 'user') {
        const ids = gone.map((r) => r.id)
        for (const child of CASCADE) {
          this.tables[child] = this.rows(child).filter((r) => !ids.includes(r.userId))
        }
      }
      return gone.length
    }
    return {
      findUnique: async ({ where }: { where: Row }) => {
        guard('findUnique')
        return this.rows(name).find((r) => matches(r, where)) ?? null
      },
      findFirst: async ({ where }: { where?: Row } = {}) => {
        guard('findFirst')
        return this.rows(name).find((r) => matches(r, where)) ?? null
      },
      findMany: async ({ where }: { where?: Row } = {}) => {
        guard('findMany')
        return this.rows(name).filter((r) => matches(r, where))
      },
      count: async ({ where }: { where?: Row } = {}) => {
        guard('count')
        return this.rows(name).filter((r) => matches(r, where)).length
      },
      create: async ({ data }: { data: Row }) => {
        guard('create')
        const row = { id: `${name}-${this.rows(name).length + 1}`, ...data }
        this.rows(name).push(row)
        return row
      },
      update: async ({ where, data }: { where: Row; data: Row }) => {
        guard('update')
        const row = this.rows(name).find((r) => matches(r, where))
        if (!row) throw Object.assign(new Error('not found'), { code: 'P2025' })
        return Object.assign(row, data)
      },
      updateMany: async ({ where, data }: { where: Row; data: Row }) => {
        guard('updateMany')
        const hit = this.rows(name).filter((r) => matches(r, where))
        hit.forEach((r) => Object.assign(r, data))
        return { count: hit.length }
      },
      delete: async ({ where }: { where: Row }) => {
        guard('delete')
        if ((await remove(where)) === 0) {
          throw Object.assign(new Error('not found'), { code: 'P2025' })
        }
        return {}
      },
      deleteMany: async ({ where }: { where: Row }) => {
        guard('deleteMany')
        return { count: await remove(where) }
      },
    }
  }

  /** Prisma client shape: any model name works; a failed transaction leaves the tables as before. */
  client(): Record<string, unknown> {
    const models = new Map<string, unknown>()
    const self: Record<string, unknown> = new Proxy(
      {},
      {
        get: (_t, prop: string) => {
          if (prop === '$transaction') {
            return async (work: unknown) => {
              const before = structuredClone(this.tables)
              try {
                return typeof work === 'function'
                  ? await work(self)
                  : await Promise.all(work as Promise<unknown>[])
              } catch (err) {
                this.tables = before
                throw err
              }
            }
          }
          if (!models.has(prop)) models.set(prop, this.model(prop))
          return models.get(prop)
        },
      }
    )
    return self
  }
}
