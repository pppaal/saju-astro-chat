/**
 * An answer that was paid is in the saved chat, whoever is still there to read
 * it: the customer who closed the page finds it hours or days later and never
 * pays for it twice. Real routes of both counselors, the real routes that save
 * a chat, credits in memory, the chats in a real Postgres engine in memory.
 * Made-up people only.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { PGlite } from '@electric-sql/pglite'
import { Prisma } from '@prisma/client'
import { memoryDb, memoryPrisma, resetMemoryDb, seedMember } from '../../../helpers/memoryDb'
import { answerStream, readAnswer, type AnswerStep } from '../../../helpers/fakeAnswerStream'

type Row = Record<string, unknown>
const { box } = vi.hoisted(() => ({ box: { chats: {} as Record<string, unknown> } }))
const redis = new Map<string, { value: unknown; until: number }>()
let clock = 0
let member = 'member-0'
let members = 0

vi.mock('@/lib/db/prisma', () => ({
  prisma: new Proxy(
    {},
    { get: (_o, p: string) => (p in box.chats ? box.chats[p] : memoryPrisma[p]) }
  ),
  Prisma: {},
}))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: async () => ({ user: { id: member } }),
}))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: () => null }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/destiny/counselorContextCache', () => ({
  ensureCounselorContext: async () => ({ stableContext: 'facts', dailyContext: 'today' }),
  buildCounselorYearDetail: async () => '',
  buildCounselorMonthDays: async () => '',
}))
vi.mock('@/lib/compatibility/compatCounselorContext', () => ({
  buildCompatCounselorContext: async () => ({ cachedUserContext: 'facts', unavailable: undefined }),
  buildCompatCoupleYearDetail: async () => '',
  buildCompatCoupleMonthDays: async () => '',
}))
vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: async () => ({
    context: { userId: member, locale: 'en', ip: '10.0.0.1' },
  }),
  createAuthenticatedGuard: (o: unknown) => o,
  extractLocale: () => 'en',
  withApiMiddleware: (h: (req: unknown, ctx: unknown) => Promise<unknown>) => (req: unknown) =>
    h(req, { userId: member, locale: 'en' }).then((r) =>
      r instanceof Response ? r : NextResponse.json(r)
    ),
}))
// A store that forgets: a text is gone when the time it was stored for is over.
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: async (k: string) => {
    const hit = redis.get(k)
    return hit && hit.until > clock ? hit.value : null
  },
  cacheSet: async (k: string, value: unknown, ttl = 3600) => {
    redis.set(k, { value, until: clock + ttl * 1000 })
    return true
  },
  CACHE_TTL: { MEDIUM: 3600 },
}))
vi.mock('@/lib/user/displayName', () => ({
  sanitizeDisplayName: () => 'Sam',
  getUserDisplayName: async () => 'Sam',
}))
vi.mock('@/lib/counselor/sessionTombstone', () => ({
  isCounselorSessionDeleted: async () => false,
}))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const HOUR = 3_600_000
const Q0 = 'What suits me best?'
const Q = 'Should I take the new job?'
const EARLIER = 'Work with people suits you best.'
const PART = 'Spring suits the move better than winter does, because the'
const ANSWER =
  'Spring suits the move better than winter does, because the money line rises in April. ' +
  'Ask for the offer in writing first.'
const WHOLE = `${ANSWER}\n||FOLLOWUP||["What about May?","Should I wait?"]`

let plays: AnswerStep[][] = []
let asked = 0
const play = (...answers: AnswerStep[][]) => {
  plays = answers
  asked = 0
}
const full = (text = WHOLE): AnswerStep[] => [{ text }, { stop: 'end_turn' }]

const person = { latitude: 41.88, longitude: -87.63, timeZone: 'America/Chicago' }
const COUNSELORS = [
  {
    name: 'for one person',
    type: 'destiny',
    path: 'counselor/realtime',
    body: { birthDate: '1990-05-15', birthTime: '08:30' },
    load: () => import('@/app/api/counselor/realtime/route'),
    loadResult: () => import('@/app/api/counselor/realtime/result/route'),
  },
  {
    name: 'for two',
    type: 'compat',
    path: 'compatibility/counselor',
    body: {
      persons: [
        { name: 'Sam', date: '1990-05-15', time: '08:30', ...person },
        { name: 'Alex', date: '1992-02-10', time: '21:10', relation: 'lover', ...person },
      ],
    },
    load: () => import('@/app/api/compatibility/counselor/route'),
    loadResult: () => import('@/app/api/compatibility/counselor/result/route'),
  },
] as const

type Saved = {
  role: string
  content: string
  incomplete?: boolean
  noCreditUsed?: boolean
  openTurn?: { id: string; about: string; at: number }
}
const user = (content: string): Saved => ({ role: 'user', content })
const said = (content: string): Saved => ({ role: 'assistant', content })
const part = (content = PART): Saved => ({ role: 'assistant', content, incomplete: true })
const open = (content = Q): Saved => ({
  ...user(content),
  openTurn: { id: 't1', about: 'a', at: 1 },
})
const OLD = [user(Q0), said(EARLIER)]

let db: PGlite
beforeAll(async () => {
  db = new PGlite()
  await db.exec(`CREATE TABLE "CounselorChatSession" (
    "id" text PRIMARY KEY, "userId" text NOT NULL, "title" text, "messages" jsonb, "type" text,
    "locale" text, "messageCount" int NOT NULL DEFAULT 0, "meta" jsonb,
    "lastMessageAt" timestamp(3), "updatedAt" timestamp(3))`)
  const json = new Set(['messages', 'meta'])
  const values = (data: Row) =>
    Object.entries(data).map(([k, v]) => (json.has(k) ? JSON.stringify(v) : v))
  const one = async (where: Row) =>
    (
      await db.query<Row>(
        `SELECT * FROM "CounselorChatSession" WHERE ${Object.keys(where)
          .map((k, i) => `"${k}" = $${i + 1}`)
          .join(' AND ')}`,
        Object.values(where)
      )
    ).rows[0] ?? null
  box.chats = {
    $executeRaw: async (strings: readonly string[], ...v: unknown[]) => {
      const q = Prisma.sql(strings as string[], ...v)
      return (await db.query(q.text, q.values)).affectedRows
    },
    counselorChatSession: {
      findUnique: ({ where }: { where: Row }) => one(where),
      findFirst: ({ where }: { where: Row }) => one(where),
      create: async ({ data }: { data: Row }) => {
        if (await one({ id: data.id })) throw Object.assign(new Error('taken'), { code: 'P2002' })
        const keys = Object.keys(data)
        await db.query(
          `INSERT INTO "CounselorChatSession" (${keys.map((k) => `"${k}"`)})
           VALUES (${keys.map((_, i) => `$${i + 1}`)})`,
          values(data)
        )
        return data
      },
      update: async ({ where, data }: { where: Row; data: Row }) => {
        await db.query(
          `UPDATE "CounselorChatSession" SET ${Object.keys(data)
            .map((k, i) => `"${k}" = $${i + 2}`)
            .join(', ')} WHERE "id" = $1`,
          [where.id, ...values(data)]
        )
        return { ...where, ...data }
      },
    },
  }
}, 60_000)
afterAll(async () => {
  await db.close()
})

const credits = () => memoryDb().t.userCredits[0].bonusCredits as number
const chat = async (): Promise<Saved[] | null> => {
  const { rows } = await db.query<{ messages: Saved[]; messageCount: number }>(
    `SELECT "messages", "messageCount" FROM "CounselorChatSession"`
  )
  if (rows.length === 0) return null
  expect(rows).toHaveLength(1)
  expect(rows[0].messageCount).toBe(rows[0].messages.length)
  return rows[0].messages.map((m) => ({
    role: m.role,
    content: m.content,
    ...(m.incomplete ? { incomplete: true } : {}),
    ...(m.openTurn ? { openTurn: m.openTurn } : {}),
  }))
}
const hasChat = (messages: Saved[]) =>
  db.query(
    `INSERT INTO "CounselorChatSession" ("id","userId","messages","messageCount")
     VALUES ('chat-1', $1, $2::jsonb, $3)`,
    [member, JSON.stringify(messages), messages.length]
  )

/** The time goes by, with the nightly job once a day. */
const wait = async (ms: number) => {
  const { sweepExpiredIdempotency } = await import('@/lib/credits/sweepExpiredIdempotency')
  const { settleTurnCharges } = await import('@/lib/credits/turnCharges')
  for (let left = ms; left > 0; left -= 24 * HOUR) {
    const step = Math.min(left, 24 * HOUR)
    clock += step
    for (const rows of Object.values(memoryDb().t)) {
      for (const row of rows) {
        for (const k of ['createdAt', 'expiresAt']) {
          if (row.source === 'purchase' && k === 'expiresAt') continue
          if (row[k] instanceof Date) row[k] = new Date(row[k].getTime() - step)
        }
      }
    }
    await sweepExpiredIdempotency()
    await settleTurnCharges()
  }
}

describe.each(COUNSELORS)('a paid answer is never lost, counselor $name', (counselor) => {
  const post = async (question = Q, key = 't1', before: Saved[] = OLD) => {
    const { POST } = await counselor.load()
    return POST(
      new NextRequest(`http://localhost/api/${counselor.path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': 'chat-1',
          'x-idempotency-key': key,
        },
        body: JSON.stringify({
          ...counselor.body,
          lang: 'en',
          messages: [...before.map(({ role, content }) => ({ role, content })), user(question)],
          turnId: key,
        }),
      })
    )
  }
  const result = async (key = 't1') => {
    const { GET } = await counselor.loadResult()
    const res = (await GET(
      new NextRequest(`http://localhost/api/${counselor.path}/result?turnId=${key}`)
    )) as Response
    return res.json()
  }
  /** What the page itself saves: the whole chat (one person), or this turn (two). */
  const pageSaves = async (messages: Saved[], turn = 2) => {
    const answer = messages[messages.length - 1]
    const asking = messages[messages.length - turn]
    const { POST } =
      counselor.type === 'compat'
        ? await import('@/app/api/counselor/chat-history/route')
        : await import('@/app/api/counselor/session/save/route')
    const body =
      counselor.type === 'compat'
        ? {
            sessionId: 'chat-1',
            type: 'compat',
            create: true,
            userMessage: asking.content,
            ...(asking.openTurn ? { openTurn: asking.openTurn } : {}),
            ...(turn === 2
              ? {
                  assistantMessage: answer.content,
                  ...(answer.incomplete ? { incomplete: true } : {}),
                }
              : {}),
          }
        : { sessionId: 'chat-1', messages }
    const res = (await POST(
      new NextRequest('http://localhost/api/save', { method: 'POST', body: JSON.stringify(body) })
    )) as Response
    expect(res.status).toBe(200)
  }
  /** The connection is lost after the first words; the server goes on. */
  const loseConnection = async (before: Saved[] = OLD) => {
    play([{ text: PART }, { wait: 30 }, { text: WHOLE.slice(PART.length) }, { stop: 'end_turn' }])
    const reader = (await post(Q, 't1', before)).body!.getReader()
    await reader.read()
    await reader.cancel()
  }
  const written = () =>
    vi.waitFor(async () => expect(await result()).toMatchObject({ ready: true }))

  beforeAll(async () => {
    await counselor.load()
    await counselor.loadResult()
  }, 120_000)
  beforeEach(async () => {
    process.env.ANTHROPIC_API_KEY = 'made-up'
    await db.exec(`DELETE FROM "CounselorChatSession"`)
    redis.clear()
    clock = Date.now()
    members += 1
    member = `reader-${members}`
    resetMemoryDb()
    seedMember(member, 5)
    vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) => {
      const steps = plays[asked] ?? plays[plays.length - 1]
      asked += 1
      return answerStream(steps, init?.signal)
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  describe('the page was closed while the server was still writing', () => {
    it('eight hours later the whole answer stands in the chat, for one credit', async () => {
      await hasChat([...OLD, open(), part()])
      await loseConnection()
      await written()
      await wait(8 * HOUR)
      expect(await chat()).toEqual([...OLD, user(Q), said(ANSWER)])
      expect(credits()).toBe(4)
    })

    it('also when the page saved nothing about this question', async () => {
      await hasChat(OLD)
      await loseConnection()
      await written()
      expect(await chat()).toEqual([...OLD, user(Q), said(ANSWER)])
    })

    it('also when this was the first question and the chat was never saved', async () => {
      await loseConnection([])
      await written()
      expect(await chat()).toEqual([user(Q), said(ANSWER)])
    })

    it('also when only the question was saved', async () => {
      await hasChat([...OLD, open()])
      await loseConnection()
      await written()
      expect(await chat()).toEqual([...OLD, user(Q), said(ANSWER)])
    })

    it.each([
      ['eight hours', 8 * HOUR],
      ['three days', 72 * HOUR],
    ])('a page that was open all the time gets it after %s, for one credit', async (_n, ms) => {
      await loseConnection()
      await written()
      await wait(ms)
      expect(await result()).toEqual({ ready: true, content: WHOLE })
      play(full('Another answer.'))
      expect((await readAnswer(await post())).text).toBe(WHOLE)
      expect(asked).toBe(0)
      expect(credits()).toBe(4)
    })
  })

  describe('the page and the server both save', () => {
    it('one question and one answer in the chat', async () => {
      await hasChat(OLD)
      play(full())
      await readAnswer(await post())
      await pageSaves([...OLD, user(Q), said(ANSWER)])
      expect(await chat()).toEqual([...OLD, user(Q), said(ANSWER)])
    })

    it('the first question of a new chat', async () => {
      play(full())
      await readAnswer(await post(Q, 't1', []))
      await pageSaves([user(Q), said(ANSWER)])
      expect(await chat()).toEqual([user(Q), said(ANSWER)])
    })

    it('the same question asked twice stays two questions', async () => {
      const second = 'This time I would look at the people first. Meet the team before you sign.'
      play(full(), full(second))
      await readAnswer(await post(Q, 't1', []))
      await pageSaves([user(Q), said(ANSWER)])
      const once = [user(Q), said(ANSWER)]
      await readAnswer(await post(Q, 't2', once))
      await pageSaves([...once, user(Q), said(second)])
      expect(await chat()).toEqual([...once, user(Q), said(second)])
      expect(credits()).toBe(3)
    })

    it('a part that is saved late never takes the place of the whole answer', async () => {
      await hasChat(OLD)
      await loseConnection()
      await written()
      await pageSaves([...OLD, open(), part()])
      expect(await chat()).toEqual([...OLD, user(Q), said(ANSWER)])
    })
  })

  it('an answer that broke off is not saved as a whole one', async () => {
    await hasChat(OLD)
    play([{ text: PART }, { error: 'overloaded_error' }])
    await readAnswer(await post())
    expect((await chat())!.filter((m) => m.content === PART && !m.incomplete)).toEqual([])
    expect(credits()).toBe(5)
  })
})
