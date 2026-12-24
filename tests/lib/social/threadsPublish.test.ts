/**
 * Threads 게시 단계 — 답을 못 받았으면 "결과를 모름"(uncertain)이고, 자동 발행은 다시 올리지 않는다.
 *
 *   - 게시(threads_publish)에서 5xx 가 한 번이라도 있었거나 연결이 끊기면, 글은 이미 올라가 있을 수
 *     있다. 뒤이은 시도가 4xx 로 끝나도 마찬가지다.
 *   - 컨테이너 단계의 실패와 게시 단계의 4xx 는 올라가지 않은 것이 확실하다 — 평범한 실패로 남아
 *     다음 자동 발행이 다시 시도한다.
 *
 * 아래 "whole path" 는 초안 저장소·발행 선택·발행 기록·어댑터가 전부 진짜 코드이고, Redis 는 메모리,
 * Threads 는 "정말 올려 놓고 503 이라고 답하거나 답 없이 끊는" 가짜 서버다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SocialPostDraft } from '@/lib/social/types'
import type { FakeRedis } from './agent/fakeRedis'

const h = vi.hoisted(() => ({ ref: null as unknown }))

vi.mock('@/lib/social/threadsToken', () => ({ getThreadsAccessToken: vi.fn(async () => 'tok') }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/cache/redis-cache', async () => {
  const m = await import('./agent/fakeRedis')
  const f = m.newFakeRedis()
  h.ref = f
  return m.createFakeRedisModule(f)
})

import { publishAndRecord } from '@/lib/social/publish'
import { threadsAdapter } from '@/lib/social/publish/threads'
import { pickNextPlatformDraft } from '@/lib/social/schedule'
import { resetFakeRedis } from './agent/fakeRedis'

type Answer = () => Response | Promise<Response>
const answer =
  (status: number, body: unknown = { error: { message: 'x' } }): Answer =>
  () =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
const cut: Answer = () => Promise.reject(new TypeError('fetch failed'))

/** 게시 단계가 부른 creation_id 들. */
let publishCalls: string[] = []
let container: Answer
let publish: Answer[]

function serve() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.signal?.aborted) throw init.signal.reason
      if (!String(url).endsWith('/threads_publish')) return container()
      publishCalls.push(new URLSearchParams(String(init?.body)).get('creation_id') ?? '')
      // 마지막 답은 되풀이한다.
      return (publish.length > 1 ? publish.shift()! : publish[0])()
    })
  )
}

/** 백오프(최대 13.5초)를 기다리지 않게 시계를 돌린다. */
async function settled<T>(work: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync()
  return work
}
const post = () => settled(threadsAdapter.publish({ caption: 'A calm day.', hashtags: [] }))

beforeEach(() => {
  publishCalls = []
  container = answer(200, { id: 'c1' })
  publish = [answer(200, { id: 't1' })]
  vi.stubEnv('THREADS_USER_ID', 'u1')
  vi.stubEnv('THREADS_ACCESS_TOKEN', 'tok')
  vi.stubEnv('SOCIAL_REPEAT_GUARD', 'off')
  vi.useFakeTimers({ now: new Date('2026-12-22T18:05:00Z') })
  serve()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('threadsAdapter — did it go out or not', () => {
  it.each<[string, Answer[], string]>([
    ['a server error on every try', [answer(503)], 'publish: 503'],
    ['a server error once, then a refusal', [answer(500), answer(400)], 'publish: 400'],
    ['a server error once, then "too many"', [answer(502), answer(429)], 'publish: 429'],
    ['a broken connection', [cut], 'fetch failed'],
    ['a refusal for now, then a broken connection', [answer(429), cut], 'fetch failed'],
    ['a yes that cannot be read', [answer(200, '<html>')], ''],
  ])('%s at the publish step: unknown, never try again', async (_name, answers, error) => {
    publish = answers
    const res = await post()
    expect(res).toMatchObject({ ok: false, platform: 'threads', uncertain: true })
    expect(res.error).toContain(error)
    // 같은 컨테이너로만 다시 부른다 — 새 컨테이너는 새 글이 된다.
    expect(new Set(publishCalls)).toEqual(new Set(['c1']))
  })

  it.each<[string, () => void, string]>([
    ['the container is refused', () => (container = answer(400)), 'container: 400'],
    ['the container meets a server error', () => (container = answer(500)), 'container: 500'],
    ['the connection breaks at the container', () => (container = cut), 'fetch failed'],
    ['the container has no number', () => (container = answer(200, {})), 'no creation id'],
    ['publishing is refused', () => (publish = [answer(400)]), 'publish: 400'],
    ['publishing is refused as "too many"', () => (publish = [answer(429)]), 'publish: 429'],
  ])('%s: surely not posted, an ordinary failure', async (_name, arrange, error) => {
    arrange()
    const res = await post()
    expect(res.ok).toBe(false)
    expect(res.error).toContain(error)
    expect(res.uncertain).toBeUndefined()
  })

  it('a later yes is a yes, also after a server error', async () => {
    publish = [answer(503), answer(200, { id: 't9' })]
    expect(await post()).toMatchObject({ ok: true, externalId: 't9' })
  })

  it('a publish call without any answer is given up in time, and is unknown too', async () => {
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValue(AbortSignal.abort(new DOMException('no answer in time', 'TimeoutError')))
    expect(await post()).toMatchObject({ ok: false, uncertain: true })
    // 발행 크론은 175초까지 새 게시를 시작하고 300초에 끊긴다 — 그 안에 기록까지 끝나야 한다.
    expect(timeout.mock.calls[0][0]).toBeLessThanOrEqual(60_000)
  })
})

describe('whole path — nothing appears on Threads twice', () => {
  const DATE = '2026-12-22'
  const KEY = `social:drafts:${DATE}`
  const redis = () => h.ref as FakeRedis
  const stored = () => (redis().store.get(KEY) as SocialPostDraft[])[0]
  /** Threads 에 보이는 글 — 컨테이너마다 하나. */
  const visible = new Set<string>()

  beforeEach(() => {
    resetFakeRedis(redis())
    visible.clear()
    let n = 0
    container = () => answer(200, { id: `c${++n}` })()
    redis().store.set(KEY, [
      {
        id: 'd1',
        date: DATE,
        locale: 'en',
        category: 'saju',
        cardName: 'Water day',
        cardImage: '',
        isReversed: false,
        hook: 'A slow start is still a start',
        status: 'approved',
        createdAt: `${DATE}T08:35:00.000Z`,
        updatedAt: `${DATE}T08:35:00.000Z`,
        variants: [{ platform: 'threads', caption: 'A calm day.', hashtags: [] }],
      } as SocialPostDraft,
    ])
  })

  const pick = () => pickNextPlatformDraft(DATE, ['en'], 'threads', new Date(`${DATE}T18:05:00Z`))
  /** 올라가긴 하지만 답이 이렇게 온다. */
  const goesUpBut = (then: Answer): Answer => {
    return () => {
      visible.add(publishCalls.at(-1)!)
      return then()
    }
  }

  it.each<[string, Answer]>([
    ['answers 503', answer(503)],
    ['cuts the line', cut],
  ])('posted, but Threads %s', async (_name, then) => {
    publish = [goesUpBut(then)]
    const first = await pick()
    expect(first?.id).toBe('d1')
    await settled(publishAndRecord(first!, ['threads']))
    expect(visible.size).toBe(1)
    expect(stored().variants[0]).toMatchObject({ publishUncertain: true })
    // 자동 발행의 다음 차례 — 고르지 않는다.
    expect(await pick()).toBeNull()
  })
})
