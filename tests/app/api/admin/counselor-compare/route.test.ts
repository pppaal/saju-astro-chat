/** /api/admin/counselor-compare: admins only, the button, the choice, the file. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 29,
    reset: Date.now() + 60000,
    limit: 30,
    headers: new Headers(),
  }),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/auth/adminAudit', () => ({ logAdminAction: vi.fn(async () => undefined) }))
vi.mock(
  '@/lib/cache/redis-cache',
  async () => (await import('../../../../lib/admin/counselorCompare/fakeRedis')).cacheFake
)
vi.mock('@/lib/admin/counselorCompare/ask', () => ({ round: vi.fn(async () => undefined) }))
vi.mock('next/server', async (load) => ({
  ...(await load<typeof import('next/server')>()),
  after: vi.fn((work: () => unknown) => void work()),
}))

import { GET, POST } from '@/app/api/admin/counselor-compare/route'
import { round } from '@/lib/admin/counselorCompare/ask'
import { claim, keep } from '@/lib/admin/counselorCompare/book'
import { TALKS } from '@/lib/admin/counselorCompare/questions'
import { isAdminUser } from '@/lib/auth/admin'
import { logAdminAction } from '@/lib/auth/adminAudit'
import { getServerSession } from '@/lib/auth/session'
import { rateLimit } from '@/lib/rateLimit'
import { redis, store } from '../../../../lib/admin/counselorCompare/fakeRedis'

const ADDRESS = 'http://localhost:3000/api/admin/counselor-compare'
const get = (query = '') => GET(new NextRequest(new URL(ADDRESS + query)))
const post = (body: unknown) =>
  POST(
    new NextRequest(new URL(ADDRESS), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  )
const answerOne = async (text: string) => {
  const call = await claim()
  await keep(call!, { at: 1, text, blocks: ['text'], retries: 0, complete: true, usd: 0.3 })
  return call!
}

beforeEach(() => {
  vi.clearAllMocks()
  store.clear()
  redis.down = false
  vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
  vi.mocked(getServerSession).mockResolvedValue({
    user: { id: 'a', email: 'admin@example.com' },
    expires: '2099-12-31',
  } as never)
  vi.mocked(isAdminUser).mockResolvedValue(true as never)
})

describe('/api/admin/counselor-compare', () => {
  it.each([
    ['a member', { user: { id: 'm', email: 'm@example.com' }, expires: '2099-12-31' }, 403],
    ['a visitor', null, 401],
  ])('refuses %s, and asks nothing', async (_who, session, status) => {
    vi.mocked(getServerSession).mockResolvedValue(session as never)
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    for (const res of [
      await get(),
      await get('?file=1'),
      await get('?talk=D01'),
      await post({ action: 'start' }),
      await post({ action: 'next' }),
    ])
      expect(res.status).toBe(status)
    expect(round).not.toHaveBeenCalled()
    expect(store.size).toBe(0)
  })

  it('asks nothing just because the page is open', async () => {
    const { data } = await (await get()).json()
    expect(data.compare).toMatchObject({ done: 0, all: 5, spentUsd: 0, maxUsd: 2, more: true })
    expect(round).not.toHaveBeenCalled()
  })

  it('lets the page look every five seconds for a whole day', async () => {
    await get()
    const [, options] = vi.mocked(rateLimit).mock.calls[0]
    // The counter of the limit never starts again while somebody keeps looking.
    expect(options.limit).toBeGreaterThan((24 * 3600) / 5)
  })

  it('starts a round when the button is pressed and writes the press down', async () => {
    expect((await post({ action: 'start' })).status).toBe(200)
    expect(round).toHaveBeenCalledTimes(1)
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'counselor.compare.start',
        targetId: 'second',
        metadata: { maxUsd: 2 },
      })
    )
    // The open page asks for the next ones without a second entry in the log.
    await post({ action: 'next' })
    expect(round).toHaveBeenCalledTimes(2)
    expect(logAdminAction).toHaveBeenCalledTimes(1)
  })

  it('starts nothing while the first question is still running', async () => {
    await claim()
    const { data } = await (await post({ action: 'next' })).json()
    expect(data.compare).toMatchObject({ running: 1, spentUsd: 0, more: false })
    expect(round).not.toHaveBeenCalled()
  })

  it('says it when there is no key or no book', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    const noKey = await post({ action: 'start' })
    expect(noKey.status).toBe(503)
    expect((await noKey.json()).error.message).toBe('no_key')
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
    redis.down = true
    for (const res of [await get(), await post({ action: 'start' })]) {
      expect(res.status).toBe(503)
      expect((await res.json()).error.message).toBe('no_book')
    }
    expect(round).not.toHaveBeenCalled()
  })

  it('keeps a choice and refuses one that makes no sense', async () => {
    const talk = TALKS[0].id
    for (const good of [['가'], []]) {
      const { data } = await (await post({ action: 'choose', talk, good })).json()
      expect(data.compare.talks[0].choice).toEqual({ good })
    }
    for (const wrong of [
      { action: 'choose', talk: 'D99', good: [] },
      { action: 'choose', talk, good: ['나'] },
      { action: 'choose', talk },
      { action: 'reset' },
      null,
    ])
      expect((await post(wrong)).status).toBe(422)
  })

  it('gives the answers of a talk by letter, and the file with everything', async () => {
    const call = await answerOne('**Yes.**\n||FOLLOWUP||["When?"]')
    const talk = await (await get(`?talk=${call.talk}`)).text()
    expect(JSON.parse(talk).data.answers).toEqual({
      [call.letter]: { text: '**Yes.**', next: ['When?'] },
    })
    expect(talk).not.toContain(call.id)

    const file = await get('?file=1')
    expect(file.headers.get('content-disposition')).toContain('answers.json')
    expect(await file.json()).toMatchObject({
      round: 'second',
      maxUsd: 2,
      spentUsd: 0.3,
      answers: { [call.id]: { text: '**Yes.**\n||FOLLOWUP||["When?"]', usd: 0.3 } },
    })
  })
})
