/**
 * 한 달 계산은 네트워크를 기다리지 않는다 (캘린더 속도, 2026-12).
 *
 * 예전엔 트랜짓 차트 · 본명 차트 · Hellenistic 분석이 저마다 Redis 를 먼저 물었다. 한 달 빌드는
 * 차트를 날마다 차례로 받으므로 왕복 31번이 줄을 섰고(서울 함수 ↔ 먼 Redis, 하나에 0.1–0.2초),
 * 처음 온 사람의 달력이 몇 초를 기다렸다. 차트 한 장 계산은 1 ms 도 안 된다. 여기서는 Redis 가
 * 켜진 것처럼 두고 본명 + 한 달을 만들어, Redis 호출이 0번인지 센다.
 *
 * @vitest-environment node
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { calls } = vi.hoisted(() => ({ calls: [] as string[] }))
vi.mock('@upstash/redis', () => ({
  Redis: class {
    get(key: string) {
      calls.push(`get ${key}`)
      return Promise.resolve(null)
    }
    set(key: string) {
      calls.push(`set ${key}`)
      return Promise.resolve('OK')
    }
  },
}))

describe('한 달 계산과 Redis', () => {
  beforeAll(() => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'http://127.0.0.1:1')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test')
  })
  afterAll(() => vi.unstubAllEnvs())

  it('본명과 그 달을 처음부터 만들어도 Redis 를 한 번도 부르지 않는다', async () => {
    const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
    const { buildCalendar } = await import('@/lib/calendar-engine/index')
    const natal = await buildNatalContext({
      birthDate: '1993-04-17',
      birthTime: '07:13',
      gender: 'female',
      latitude: 40.7128,
      longitude: -74.006,
      timeZone: 'America/New_York',
      now: new Date('2026-12-23T15:00:00Z'),
    })
    const cells = await buildCalendar(
      natal,
      {
        start: '2026-12-01T00:00:00.000Z',
        end: '2026-12-31T23:59:59.999Z',
        granularity: 'day',
      },
      { includeEvidence: false }
    )
    expect(cells).toHaveLength(31)
    expect(calls).toEqual([])
  }, 60_000)
})
