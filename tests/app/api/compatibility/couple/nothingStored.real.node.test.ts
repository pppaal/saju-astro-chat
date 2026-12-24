/**
 * The page says "We don't keep the birthdays." So with a store that is switched on, a report and its
 * dates may write nothing about a birth: not in a value and, just as bad, not in the name of a key.
 *
 * @vitest-environment node
 */
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { sent } = vi.hoisted(() => ({ sent: [] as string[] }))
vi.mock('@upstash/redis', () => {
  /** Notes every command with everything that goes along, and answers as an empty store would. */
  const command =
    (name: string) =>
    (...args: unknown[]) => {
      sent.push(JSON.stringify([name, ...args]))
      return Promise.resolve(name === 'get' ? null : name.startsWith('mget') ? [] : 1)
    }
  class Redis {
    constructor() {
      return new Proxy(this, {
        get: (_target, name) =>
          typeof name === 'string' && name !== 'then' ? command(name) : undefined,
      })
    }
  }
  return { Redis }
})

import { describeRealEphemeris } from '../../../../helpers/realEphemeris'
import { ETHAN, MAYA } from '../../../../lib/compatibility/coupleReport/people'

/** The date in the spellings a key or a chart could have, the time, and the place. */
const BIRTH =
  /1993-?0?4-?17|1991-?10-?0?2|1993\D+4\D+17|1991\D+10\D+2\D|07:?40|21:?15|Chicago|Denver|41\.8|39\.7|87\.6|104\.9/

const ask = (path: string) =>
  new NextRequest(`https://destinypal.com/api/compatibility/couple${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.9.1' },
    body: JSON.stringify({
      kind: 'dating',
      first: MAYA,
      second: ETHAN,
      timeZone: 'America/New_York',
    }),
  })

describeRealEphemeris('a report and its dates', () => {
  beforeAll(() => {
    vi.resetModules()
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'http://127.0.0.1:1')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test')
    vi.stubEnv('PUBLIC_API_TOKEN', '')
    vi.stubEnv('NEXT_PUBLIC_API_TOKEN', '')
  })
  afterAll(() => vi.unstubAllEnvs())

  it('leave nothing about a birth in the store', async () => {
    const { cacheSet } = await import('@/lib/cache/redis-cache')
    await cacheSet('a-key', 'a value', 60)
    // The stand-in is really in the place of the store, otherwise this test would see nothing.
    expect(sent.join()).toContain('a-key')

    const report = await (await import('@/app/api/compatibility/couple/route')).POST(ask(''))
    expect(report.status).toBe(200)
    const dates = await (
      await import('@/app/api/compatibility/couple/dates/route')
    ).POST(ask('/dates'))
    expect(dates.status).toBe(200)
    expect(sent.filter((command) => BIRTH.test(command))).toEqual([])
    expect(sent.filter((command) => /natal|hellenistic|chart|saju/i.test(command))).toEqual([])
  }, 180_000)
})
