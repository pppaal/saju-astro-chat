/**
 * deferToAfter — 요청 안에서는 next/server after() 에 맡긴다(응답 뒤). 한 주소가 하루에 남기는 결과 수도
 * 거기서 센다: 넘으면 쓰지 않는다(결과는 이미 화면에 있다). 요청 밖(테스트 · 스크립트)에서는 세지 않고
 * 바로 시작만 한다(기다리지 않는다). 주소는 문서용 예시(203.0.113.x)만 쓴다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const net = vi.hoisted(() => ({ after: vi.fn(), headers: vi.fn(), rateLimit: vi.fn() }))
vi.mock('next/server', async (orig) => ({
  ...(await orig<typeof import('next/server')>()),
  after: net.after,
}))
vi.mock('next/headers', () => ({ headers: net.headers }))
vi.mock('@/lib/cache/redis-rate-limit', () => ({ rateLimit: net.rateLimit }))

import { deferToAfter, KEPT_RESULTS_PER_DAY } from '@/app/calendar/deferWrite'

const from = (ip: string) => async () => new Headers({ 'x-forwarded-for': ip })
/** 응답이 나간 뒤 — 맡겨 둔 일을 모두 돌린다. */
const answerSent = () => Promise.all(net.after.mock.calls.map(([task]) => task()))

describe('deferToAfter', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T18:00:00Z') })
    net.after.mockReset()
    net.headers.mockReset().mockImplementation(from('203.0.113.7'))
    net.rateLimit.mockReset().mockResolvedValue({ allowed: true })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('inside a request nothing happens before the answer: write and count wait for after()', async () => {
    const task = vi.fn(async () => undefined)
    deferToAfter(task)
    await Promise.resolve()
    expect(net.after).toHaveBeenCalledTimes(1)
    expect(net.rateLimit).not.toHaveBeenCalled()
    expect(task).not.toHaveBeenCalled()

    await answerSent()
    expect(task).toHaveBeenCalledTimes(1)
    expect(net.rateLimit).toHaveBeenCalledTimes(1)
    expect(net.rateLimit).toHaveBeenCalledWith('kept-results:2026-12-26:203.0.113.7', {
      limit: KEPT_RESULTS_PER_DAY,
      windowSeconds: 86_400,
    })
  })

  it('over the daily number of its address the result is not kept', async () => {
    net.rateLimit.mockResolvedValue({ allowed: false })
    const task = vi.fn(async () => undefined)
    deferToAfter(task)
    await answerSent()
    expect(task).not.toHaveBeenCalled()
  })

  it('one address cannot use up the number of another, and the next day starts at zero', async () => {
    const counts = new Map<string, number>()
    net.rateLimit.mockImplementation(async (key: string, { limit }: { limit: number }) => {
      counts.set(key, (counts.get(key) ?? 0) + 1)
      return { allowed: counts.get(key)! <= limit }
    })
    const kept = async () => {
      net.after.mockClear()
      const task = vi.fn(async () => undefined)
      deferToAfter(task)
      await answerSent()
      return task.mock.calls.length === 1
    }
    for (let i = 0; i < KEPT_RESULTS_PER_DAY; i++) expect(await kept()).toBe(true)
    expect(await kept()).toBe(false)

    net.headers.mockImplementation(from('203.0.113.8'))
    expect(await kept()).toBe(true)

    net.headers.mockImplementation(from('203.0.113.7'))
    vi.setSystemTime(new Date('2026-12-27T00:00:01Z'))
    expect(await kept()).toBe(true)
  })

  it('reads the address before after(): inside it a page may not ask for the headers', async () => {
    let answered = false
    net.headers.mockImplementation(async () => {
      if (answered) throw new Error('used `headers()` inside `after()` while rendering')
      return new Headers({ 'x-forwarded-for': '203.0.113.7' })
    })
    const task = vi.fn(async () => undefined)
    deferToAfter(task)
    answered = true
    await answerSent()
    expect(task).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['after()', net.after],
    ['headers()', net.headers],
  ])(
    'outside a request scope (%s throws) it just starts the write and counts nothing',
    (_name, api) => {
      api.mockImplementationOnce(() => {
        throw new Error('called outside a request scope')
      })
      const task = vi.fn(async () => undefined)
      expect(() => deferToAfter(task)).not.toThrow()
      expect(task).toHaveBeenCalledTimes(1)
      expect(net.rateLimit).not.toHaveBeenCalled()
    }
  )
})
