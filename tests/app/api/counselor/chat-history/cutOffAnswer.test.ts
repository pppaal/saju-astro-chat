/**
 * An answer that broke off, in the saved chats. Counselor for two: the full
 * answer to the same question takes its place; the one UPDATE statement runs on
 * a real Postgres engine in memory.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { PGlite } from '@electric-sql/pglite'
import { Prisma } from '@prisma/client'

const { box } = vi.hoisted(() => ({ box: { run: null as null | ((q: Prisma.Sql) => unknown) } }))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    $executeRaw: (strings: readonly string[], ...values: unknown[]) =>
      box.run!(Prisma.sql(strings as string[], ...values)),
    counselorChatSession: { create: vi.fn() },
  },
}))
vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware:
    (handler: (req: unknown, ctx: unknown) => Promise<Response>) => (req: unknown) =>
      handler(req, { userId: 'member' }).then((r) =>
        r instanceof Response ? r : NextResponse.json(r)
      ),
  createAuthenticatedGuard: () => ({}),
  extractLocale: () => 'en',
}))
vi.mock('@/lib/counselor/sessionTombstone', () => ({
  isCounselorSessionDeleted: async () => false,
}))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { POST } from '@/app/api/counselor/chat-history/route'
import { counselorSessionSaveRequestSchema } from '@/lib/api/zodValidation/user'

type Stored = {
  role: string
  content: string
  incomplete?: boolean
  noCreditUsed?: boolean
  openTurn?: { id: string; about: string; at: number }
  turn?: string
}
const Q = 'What is good this spring?'
let db: PGlite

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`CREATE TABLE "CounselorChatSession" (
    "id" text PRIMARY KEY, "userId" text NOT NULL, "title" text, "messages" jsonb,
    "messageCount" int NOT NULL DEFAULT 0, "meta" jsonb,
    "lastMessageAt" timestamp(3), "updatedAt" timestamp(3))`)
  box.run = async (q) => (await db.query(q.text, q.values)).affectedRows
}, 60_000)
afterAll(async () => {
  await db.close()
})

const stored = async (messages: Stored[] | null) => {
  await db.query(
    `INSERT INTO "CounselorChatSession" ("id","userId","messages","messageCount")
     VALUES ('chat', 'member', $1::jsonb, $2)`,
    [messages && JSON.stringify(messages), messages?.length ?? 0]
  )
}
const save = async (body: Record<string, unknown>) => {
  const res = await POST(
    new NextRequest('http://localhost/api/counselor/chat-history', {
      method: 'POST',
      body: JSON.stringify({ sessionId: 'chat', type: 'compat', create: true, ...body }),
    })
  )
  expect(res.status).toBe(200)
}
const read = async () => {
  const { rows } = await db.query<{ messages: Stored[]; messageCount: number }>(
    `SELECT "messages", "messageCount" FROM "CounselorChatSession"`
  )
  expect(rows[0].messageCount).toBe(rows[0].messages.length)
  return rows[0].messages.map(({ role, content, incomplete, noCreditUsed, openTurn }) => ({
    role,
    content,
    ...(incomplete ? { incomplete } : {}),
    ...(noCreditUsed ? { noCreditUsed } : {}),
    ...(openTurn ? { openTurn } : {}),
  }))
}
const user = (content: string): Stored => ({ role: 'user', content })
const said = (content: string): Stored => ({ role: 'assistant', content })
const cut = (content: string): Stored => ({
  role: 'assistant',
  content,
  incomplete: true,
  noCreditUsed: true,
})
const OLD = [user('Hello?'), said('Hello.')]

beforeEach(async () => {
  await db.exec(`DELETE FROM "CounselorChatSession"`)
})

describe('the saved chat of the counselor for two', () => {
  it('keeps the marks of an answer that broke off', async () => {
    await stored(OLD)
    await save({ userMessage: Q, assistantMessage: 'In sp', incomplete: true, noCreditUsed: true })
    expect(await read()).toEqual([...OLD, user(Q), cut('In sp')])
  })

  it('the full answer takes the place of the part', async () => {
    await stored([...OLD, user(Q), cut('In sp')])
    await save({ userMessage: Q, assistantMessage: 'In spring, rest.' })
    expect(await read()).toEqual([...OLD, user(Q), said('In spring, rest.')])
  })

  it('broken off twice: one part is kept', async () => {
    await stored([user(Q), cut('In sp')])
    await save({ userMessage: Q, assistantMessage: 'In spring', incomplete: true })
    expect(await read()).toEqual([user(Q), { ...said('In spring'), incomplete: true }])
  })

  it('the connection was lost: the open question is kept, and its answer takes its place', async () => {
    const openTurn = { id: 'key-1', about: 'abc', at: 1 }
    await stored(OLD)
    await save({ userMessage: Q, openTurn })
    expect(await read()).toEqual([...OLD, { ...user(Q), openTurn }])
    await save({ userMessage: Q, assistantMessage: 'In sp', incomplete: true, openTurn })
    expect(await read()).toEqual([
      ...OLD,
      { ...user(Q), openTurn },
      { ...said('In sp'), incomplete: true },
    ])
    await save({ userMessage: Q, assistantMessage: 'In spring, rest.' })
    expect(await read()).toEqual([...OLD, user(Q), said('In spring, rest.')])
  })

  it('the server was faster: its answer stays when the page saves the open question later', async () => {
    const openTurn = { id: 'key-1', about: 'abc', at: 1 }
    await stored([...OLD, { ...user(Q), turn: 'key-1' }, said('In spring, rest.')])
    await save({ userMessage: Q, openTurn })
    await save({ userMessage: Q, assistantMessage: 'In sp', incomplete: true, openTurn })
    await save({ userMessage: Q, assistantMessage: 'In spring, rest.' })
    expect(await read()).toEqual([...OLD, user(Q), said('In spring, rest.')])

    // Another open question with the same words is a new one.
    await save({ userMessage: Q, openTurn: { ...openTurn, id: 'key-2' } })
    expect(await read()).toHaveLength(5)
  })

  it('another question leaves the part where it is', async () => {
    await stored([user(Q), cut('In sp')])
    await save({ userMessage: 'And in May?', assistantMessage: 'May is calm.' })
    expect(await read()).toEqual([user(Q), cut('In sp'), user('And in May?'), said('May is calm.')])
  })

  it('the same question after a full answer is one more question', async () => {
    await stored([user(Q), said('Rest.')])
    await save({ userMessage: Q, assistantMessage: 'Rest again.' })
    expect(await read()).toEqual([user(Q), said('Rest.'), user(Q), said('Rest again.')])
  })

  it('a chat without messages gets its first two', async () => {
    await stored(null)
    await save({ userMessage: Q, assistantMessage: 'Rest.' })
    expect(await read()).toEqual([user(Q), said('Rest.')])
  })
})

describe('the saved chat of the counselor for one person', () => {
  it('keeps the marks, and drops one of the wrong form without refusing the chat', () => {
    const openTurn = { id: 'key-1', about: 'abc', at: 1 }
    const saved = counselorSessionSaveRequestSchema.parse({
      sessionId: 'chat',
      messages: [
        user(Q),
        cut('In sp'),
        { ...said('Hello.'), incomplete: 'yes' },
        { ...user(Q), openTurn },
        { ...user(Q), openTurn: 'key-1' },
      ],
    }).messages
    expect(saved[0]).toEqual(user(Q))
    expect(saved[1]).toEqual(cut('In sp'))
    expect(saved[2].incomplete).toBeUndefined()
    expect(saved[3].openTurn).toEqual(openTurn)
    expect(saved[4].openTurn).toBeUndefined()
  })
})
