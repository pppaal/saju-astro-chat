/**
 * @vitest-environment node
 *
 * /2027 with TWO_REPORTS on: what the server hands to the page, with the real sky and made-up people.
 * Free means months only, no model and no credits; the same birthday is worked out once a day; and with
 * the switch off the old preview comes out, whatever is stored under the new names.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}))
vi.mock('@/i18n/server', () => ({ detectServerLocale: async () => 'en' }))
vi.mock('@/lib/cache/redis-rate-limit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))
const never = vi.hoisted(() => () => {
  throw new Error('the free page must not touch this')
})
vi.mock('@/lib/llm/claude', () => ({
  callClaude: never,
  callClaudeStream: never,
  isClaudeAvailable: never,
}))
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: never }))
vi.mock('@/lib/credits/creditService', () => ({ consumeCredits: never, canUseCredits: never }))
vi.mock('@/lib/credits/refundOnce', () => ({ refundCreditsOnce: never }))

const owner = vi.hoisted(() => ({
  session: null as { user: { id: string } } | null,
  rows: [] as Array<{ id: string; inputHash: string; status: string }>,
}))
vi.mock('@/lib/auth/session', () => ({ getServerSession: async () => owner.session }))
vi.mock('@/lib/destiny/yearReport/store', () => ({ listForOwner: async () => owner.rows }))

const store = vi.hoisted(() => ({ map: new Map<string, string>(), gets: [] as string[] }))
vi.mock('@/lib/cache/redis-cache', async (original) => ({
  ...(await original<typeof import('@/lib/cache/redis-cache')>()),
  cacheGetResult: async (key: string) => {
    if (key.startsWith('year-')) store.gets.push(key)
    const kept = store.map.get(key)
    return { hit: kept !== undefined, data: kept === undefined ? null : JSON.parse(kept) }
  },
  cacheSet: async (key: string, value: unknown) => {
    store.map.set(key, JSON.stringify(value))
    return true
  },
}))

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { loadYearTeaser } = await import('@/app/2027/loadYearTeaser')
const { generateMetadata } = await import('@/app/2027/page')
const { normalizeYearReportInput } = await import('@/lib/destiny/yearReport/input')

const NOW = new Date('2026-12-23T18:00:00Z')
const DENVER = {
  date: '1994-08-19',
  time: '09:55',
  tu: '0',
  gender: 'female',
  lat: '39.74',
  lng: '-104.99',
  tz: 'America/Denver',
  vtz: 'America/Denver',
  place: 'Denver',
}
const CHICAGO_TEEN = {
  ...DENVER,
  date: '2009-04-12',
  time: '15:20',
  gender: 'male',
  lat: '41.88',
  lng: '-87.63',
  tz: 'America/Chicago',
  vtz: 'America/Chicago',
  place: 'Chicago',
}
const A_DAY =
  /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?[\s\u00a0]\d|2027-\d\d|\d+일/

async function free(query: Record<string, string>) {
  const data = await loadYearTeaser(query, NOW)
  if (data.kind !== 'free') throw new Error(`expected the new page, got ${data.kind}`)
  return data
}

beforeEach(() => {
  vi.stubEnv('TWO_REPORTS', 'on')
  vi.stubEnv('NEXTAUTH_SECRET', 'made-up-secret-for-this-test')
  vi.stubEnv('VERCEL_GIT_COMMIT_SHA', '0123456789abcdef')
  owner.session = null
  owner.rows = []
  store.map.clear()
  store.gets = []
})
afterEach(() => vi.unstubAllEnvs())

describeRealEphemeris('/2027 with the new report', () => {
  it('hands over both versions with months and without a day', async () => {
    const { free: versions, birth, place, viewerTz } = await free(DENVER)
    expect(Object.keys(versions).sort()).toEqual(['single', 'with'])
    expect(versions.single?.headline).toBe('Look for this face in August.')
    expect(versions.with?.headline).toBe('Keep one evening in September for the two of you.')
    expect(JSON.stringify(versions)).not.toMatch(A_DAY)
    expect(birth.birthDate).toBe('1994-08-19')
    expect([place, viewerTz]).toEqual(['Denver', 'America/Denver'])
  })

  it('has one version under 19, with nothing about a partner', async () => {
    const { free: versions } = await free(CHICAGO_TEEN)
    expect(Object.keys(versions)).toEqual(['young'])
    expect(versions.young?.share).toBeNull()
    expect(JSON.stringify(versions)).not.toMatch(A_DAY)
  })

  it('draws no face without a birth time', async () => {
    const { free: versions } = await free({ ...DENVER, tu: '1' })
    expect(versions.single?.art.kind).toBe('thing')
    expect(versions.single?.artNote).toMatch(/birth time/)
  })

  it('works out the same birthday once a day, under a name without a birthday', async () => {
    const first = await free(DENVER)
    const kept = [...store.map.keys()].filter((key) => key.startsWith('year-'))
    expect(kept).toEqual([expect.stringMatching(/^year-free:v2:[0-9a-f]{40}$/)])
    const stored = JSON.parse(store.map.get(kept[0])!)
    stored.single.headline = 'From the store'
    store.map.set(kept[0], JSON.stringify(stored))
    const second = await free(DENVER)
    expect(second.free.single?.headline).toBe('From the store')
    expect(second.free.with).toEqual(first.free.with)
    expect((await free({ ...DENVER, vtz: 'Asia/Seoul' })).free.single?.headline).not.toBe(
      'From the store'
    )
  })

  it('works a stored value out again when it is not a free page', async () => {
    await free(DENVER)
    const [key] = [...store.map.keys()].filter((k) => k.startsWith('year-free'))
    store.map.set(key, JSON.stringify({ single: { broken: true } }))
    expect((await free(DENVER)).free.single?.headline).toBe('Look for this face in August.')
  })

  it('knows the report somebody already has for this birthday', async () => {
    const { inputHash } = normalizeYearReportInput(
      (await free(DENVER)).birth,
      'America/Denver',
      2027
    )
    owner.session = { user: { id: 'made-up-user' } }
    owner.rows = [{ id: 'ckreport0001', inputHash, status: 'completed' }]
    expect((await free(DENVER)).owned).toEqual({ reportId: 'ckreport0001', hasAny: true })
    expect((await free(CHICAGO_TEEN)).owned).toEqual({ reportId: null, hasAny: true })
  })

  it('is the old preview with the switch off', async () => {
    await free(DENVER)
    vi.stubEnv('TWO_REPORTS', '')
    store.gets = []
    const before = await loadYearTeaser(DENVER, NOW)
    expect(before.kind).toBe('ok')
    expect(before).toHaveProperty('preview.year', 2027)
    expect(store.gets).toEqual([expect.stringMatching(/^year-preview:v1:/)])
  })

  it('names the new report for search and links only while the switch is on', async () => {
    const title = async () =>
      (await generateMetadata({ searchParams: Promise.resolve({}) })).title as string
    expect(await title()).toBe('Your 2027 Report')
    vi.stubEnv('TWO_REPORTS', 'off')
    expect(await title()).toBe('Your 2027 Calendar')
  })
})
