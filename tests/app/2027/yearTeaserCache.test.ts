/**
 * /2027 무료 미리보기 캐시 — (출생 입력, 보는 사람 tz) 키, 같은 입력은 hit · 다른 tz 는 miss,
 * 키 · 로그에 출생 값 없음, owned · degraded 는 캐시 밖, IP 한도는 예전 그대로(hit 에도 건다).
 * 합성 출생 값만 쓴다(1992-03-14 08:30 Austin, 1988-11-02 시간 미상 Chicago).
 *
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createHmac } from 'node:crypto'

vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))
// after() 대역 — 기본은 요청 밖(던진다 → 바로 쓴다). inRequest 면 맡긴 일을 모아 둔다.
const request = vi.hoisted(() => ({ on: false, tasks: [] as Array<() => unknown> }))
vi.mock('next/server', async (orig) => ({
  ...(await orig<typeof import('next/server')>()),
  after: (task: () => unknown) => {
    if (!request.on) throw new Error('`after` was called outside a request scope')
    request.tasks.push(task)
  },
}))
vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))
const rl = vi.hoisted(() => ({ allowed: true, keep: true, calls: [] as string[] }))
vi.mock('@/lib/cache/redis-rate-limit', () => ({
  rateLimit: vi.fn(async (key: string) => {
    rl.calls.push(key)
    const allowed = key.startsWith('kept-results:') ? rl.keep : rl.allowed
    return { allowed, headers: new Headers() }
  }),
}))
vi.mock('@/app/calendar/loadTierData', async (orig) => {
  const actual = await orig<typeof import('@/app/calendar/loadTierData')>()
  return { ...actual, loadSessionBirth: vi.fn(async () => ({ kind: 'anonymous' })) }
})
const owner = vi.hoisted(() => ({
  session: null as { user: { id: string } } | null,
  rows: [] as Array<{ id: string; inputHash: string; status: string }>,
}))
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn(async () => owner.session) }))
vi.mock('@/lib/destiny/yearReport/store', () => ({ listForOwner: vi.fn(async () => owner.rows) }))

// 엔진 풀빌드 횟수를 센다(실제 엔진을 그대로 부른다). degraded 모드는 점성 빠짐을 흉내 낸다.
const facts = vi.hoisted(() => ({ builds: 0, degraded: false }))
vi.mock('@/lib/destiny/yearReport/facts', async (orig) => {
  const actual = await orig<typeof import('@/lib/destiny/yearReport/facts')>()
  return {
    ...actual,
    buildYearReportFacts: vi.fn(async (...args: Parameters<typeof actual.buildYearReportFacts>) => {
      facts.builds += 1
      if (facts.degraded) return { degraded: true }
      return actual.buildYearReportFacts(...args)
    }),
  }
})

// Redis 대역 — JSON 왕복(실제 Upstash 처럼), 키 · TTL 기록, 실패 모드에선 실제처럼 키를 로그에 남긴다.
const log = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }))
vi.mock('@/lib/logger', () => ({ logger: log }))
const store = vi.hoisted(() => ({
  map: new Map<string, string>(),
  gets: [] as string[],
  sets: [] as Array<{ key: string; ttl: number; value: unknown }>,
  failGet: false,
}))
vi.mock('@/lib/cache/redis-cache', async (orig) => ({
  ...(await orig<typeof import('@/lib/cache/redis-cache')>()),
  cacheGetResult: vi.fn(async (key: string) => {
    store.gets.push(key)
    if (store.failGet) {
      log.warn('[Redis] Get failed, falling back to uncached path', { key })
      return { hit: false, data: null, error: new Error('down') }
    }
    const raw = store.map.get(key)
    return raw === undefined ? { hit: false, data: null } : { hit: true, data: JSON.parse(raw) }
  }),
  cacheSet: vi.fn(async (key: string, value: unknown, ttl: number) => {
    store.sets.push({ key, ttl, value })
    store.map.set(key, JSON.stringify(value))
    return true
  }),
}))

const { loadYearTeaser } = await import('@/app/2027/loadYearTeaser')
const {
  yearTeaserCacheKey,
  yearTeaserDeployTag,
  yearTeaserCacheSecret,
  resetYearTeaserInflightForTests,
  YEAR_TEASER_CACHE_TTL_SECONDS,
} = await import('@/app/2027/yearTeaserCache')
const { normalizeYearReportInput } = await import('@/lib/destiny/yearReport/input')
const { BLOB_FORM, decodeBlob } = await import('@/lib/calendar-engine/blobCodec')

const NOW = new Date('2027-01-20T17:00:00Z')
const AUSTIN = {
  date: '1992-03-14',
  time: '08:30',
  tu: '0',
  lat: '30.2672',
  lng: '-97.7431',
  tz: 'America/Chicago',
  gender: 'female',
}
const BIRTH_VALUES = ['1992-03-14', '08:30', '30.2672', '-97.7431']
const KEY_RE = /^year-preview:v2:[0-9a-f]{40}$/

const snap = (viewerTz: string, birthDate = '1992-03-14') =>
  normalizeYearReportInput(
    {
      birthDate,
      birthTime: '08:30',
      birthTimeUnknown: false,
      gender: 'female',
      latitude: 30.2672,
      longitude: -97.7431,
      timezone: 'America/Chicago',
      birthCityUnknown: false,
    },
    viewerTz,
    2027
  ).snapshot
const OPTS = { tag: 'abc1234def56', secret: 'test-secret-0123456789abcdef' }

describe('yearTeaserCacheKey (pure)', () => {
  const base = { targetYear: 2027, lang: 'en', asOf: '2027-01-20' }

  it('same input → same key; opaque shape with no birth values', () => {
    const a = yearTeaserCacheKey({ ...base, snapshot: snap('America/New_York') }, OPTS)
    const b = yearTeaserCacheKey({ ...base, snapshot: snap('America/New_York') }, OPTS)
    expect(a).toBe(b)
    expect(a).toMatch(KEY_RE)
    for (const v of [...BIRTH_VALUES, 'America/Chicago', 'America/New_York', 'female']) {
      expect(a).not.toContain(v)
    }
  })

  it('different viewer zone, day, language, year, birth, deploy or secret → different key', () => {
    const k = (p: Partial<typeof base> & { tz?: string; date?: string }, o = OPTS) =>
      yearTeaserCacheKey(
        { ...base, ...p, snapshot: snap(p.tz ?? 'America/New_York', p.date ?? '1992-03-14') },
        o
      )
    const ref = k({})
    const others = [
      k({ tz: 'America/Los_Angeles' }),
      k({ asOf: '2027-01-21' }),
      k({ lang: 'ko' }),
      k({ targetYear: 2028 }),
      k({ date: '1992-03-15' }),
      k({}, { ...OPTS, tag: 'fff1234def56' }),
      k({}, { ...OPTS, secret: 'another-secret-0123456789' }),
    ]
    for (const o of others) {
      expect(o).toMatch(KEY_RE)
      expect(o).not.toBe(ref)
    }
    expect(new Set(others).size).toBe(others.length)
  })

  it('the server secret is not used as the HMAC key itself (a purpose key is derived from it)', () => {
    const p = { ...base, snapshot: snap('America/New_York') }
    const key = yearTeaserCacheKey(p, OPTS)!
    const s = p.snapshot
    const material = JSON.stringify([
      2,
      OPTS.tag,
      p.targetYear,
      p.lang,
      p.asOf,
      s.birthDate,
      s.birthTime,
      s.timeUnknown,
      s.gender,
      s.latitude,
      s.longitude,
      s.birthTz,
      s.cityUnknown,
      s.datesTz,
    ])
    const direct = createHmac('sha256', OPTS.secret).update(material).digest('hex').slice(0, 40)
    expect(key.endsWith(direct)).toBe(false)
  })

  it('no deploy tag or no secret → null (no caching)', () => {
    const p = { ...base, snapshot: snap('America/New_York') }
    expect(yearTeaserCacheKey(p, { ...OPTS, tag: null })).toBeNull()
    expect(yearTeaserCacheKey(p, { ...OPTS, secret: null })).toBeNull()
  })

  it('deploy tag and secret come from existing env only', () => {
    expect(yearTeaserDeployTag({ VERCEL_GIT_COMMIT_SHA: 'ABCDEF1234567890' })).toBe('abcdef123456')
    expect(yearTeaserDeployTag({})).toBeNull()
    expect(yearTeaserDeployTag({ VERCEL_GIT_COMMIT_SHA: 'not-a-sha' })).toBeNull()
    expect(yearTeaserCacheSecret({ NEXTAUTH_SECRET: 'x'.repeat(32) })).toBe('x'.repeat(32))
    expect(yearTeaserCacheSecret({ AUTH_SECRET: 'y'.repeat(20) })).toBe('y'.repeat(20))
    expect(yearTeaserCacheSecret({ NEXTAUTH_SECRET: 'short' })).toBeNull()
    expect(yearTeaserCacheSecret({})).toBeNull()
  })
})

describe('loadYearTeaser with the preview cache', () => {
  const saved = { sha: process.env.VERCEL_GIT_COMMIT_SHA, secret: process.env.NEXTAUTH_SECRET }
  beforeEach(() => {
    process.env.YEAR_REPORT_2027 = 'on'
    process.env.VERCEL_GIT_COMMIT_SHA = '0123456789abcdef0123456789abcdef01234567'
    process.env.NEXTAUTH_SECRET = 'dev-secret-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
    request.on = false
    request.tasks = []
    rl.allowed = true
    rl.keep = true
    rl.calls = []
    owner.session = null
    owner.rows = []
    facts.builds = 0
    facts.degraded = false
    store.map.clear()
    store.gets = []
    store.sets = []
    store.failGet = false
    log.error.mockReset()
    log.warn.mockReset()
    resetYearTeaserInflightForTests()
  })
  afterEach(() => {
    delete process.env.YEAR_REPORT_2027
    if (saved.sha === undefined) delete process.env.VERCEL_GIT_COMMIT_SHA
    else process.env.VERCEL_GIT_COMMIT_SHA = saved.sha
    if (saved.secret === undefined) delete process.env.NEXTAUTH_SECRET
    else process.env.NEXTAUTH_SECRET = saved.secret
  })

  it('same birth input + same viewer zone → second load is a cache hit (no second engine build)', async () => {
    const q = { ...AUSTIN, vtz: 'America/New_York' }
    const a = await loadYearTeaser(q, NOW)
    if (a.kind !== 'ok') throw new Error(a.kind)
    expect(facts.builds).toBe(1)
    expect(store.sets).toHaveLength(1)
    expect(store.sets[0].ttl).toBe(YEAR_TEASER_CACHE_TTL_SECONDS)
    expect(store.sets[0].key).toMatch(KEY_RE)

    const b = await loadYearTeaser(q, NOW)
    if (b.kind !== 'ok') throw new Error(b.kind)
    expect(facts.builds).toBe(1)
    expect(store.sets).toHaveLength(1)
    expect(store.gets).toEqual([store.sets[0].key, store.sets[0].key])
    // 캐시에서 온 화면이 계산한 화면과 같다.
    expect(b.preview).toEqual(a.preview)
    expect(b.tz).toBe('America/New_York')
    expect(b.serverToday).toBe(a.serverToday)
    expect(b.birth).toEqual(a.birth)
  })

  it('is stored packed: a fraction of the size, the same preview to the letter', async () => {
    const r = await loadYearTeaser({ ...AUSTIN, vtz: 'America/New_York' }, NOW)
    if (r.kind !== 'ok') throw new Error(r.kind)
    const stored = store.sets[0].value as { __c?: string }
    expect(stored.__c).toBe(BLOB_FORM)
    const plain = JSON.stringify({ preview: r.preview, tz: r.tz, serverToday: r.serverToday })
    expect(JSON.stringify(decodeBlob(stored))).toBe(plain)
    expect(JSON.stringify(stored).length).toBeLessThan(plain.length / 3)
  })

  it('is written after the answer, and only within the daily number of the address', async () => {
    request.on = true
    const q = { ...AUSTIN, vtz: 'America/New_York' }
    expect((await loadYearTeaser(q, NOW)).kind).toBe('ok')
    expect(store.sets).toHaveLength(0)
    await Promise.all(request.tasks.map((task) => task()))
    expect(store.sets).toHaveLength(1)

    // 넘은 주소 — 미리보기는 그대로 보이고, 저장만 하지 않는다.
    request.tasks = []
    rl.keep = false
    const la = await loadYearTeaser({ ...AUSTIN, vtz: 'America/Los_Angeles' }, NOW)
    expect(la.kind).toBe('ok')
    await Promise.all(request.tasks.map((task) => task()))
    expect(store.sets).toHaveLength(1)
  })

  it('a stored value that cannot be unpacked is a miss: computed again and replaced', async () => {
    const q = { ...AUSTIN, vtz: 'America/New_York' }
    await loadYearTeaser(q, NOW)
    const key = store.sets[0].key
    store.map.set(key, JSON.stringify({ __c: BLOB_FORM, d: 'bm90IGJyb3RsaQ==' }))
    expect((await loadYearTeaser(q, NOW)).kind).toBe('ok')
    expect(facts.builds).toBe(2)
    expect((await loadYearTeaser(q, NOW)).kind).toBe('ok')
    expect(facts.builds).toBe(2)
  })

  it('different viewer zone → miss (dates are written in that zone)', async () => {
    const ny = await loadYearTeaser({ ...AUSTIN, vtz: 'America/New_York' }, NOW)
    const la = await loadYearTeaser({ ...AUSTIN, vtz: 'America/Los_Angeles' }, NOW)
    if (ny.kind !== 'ok' || la.kind !== 'ok') throw new Error('expected ok')
    expect(facts.builds).toBe(2)
    expect(store.sets).toHaveLength(2)
    expect(store.sets[0].key).not.toBe(store.sets[1].key)
    expect(la.tz).toBe('America/Los_Angeles')
    expect(la.preview.newYear).not.toEqual(ny.preview.newYear)
  })

  it('a new day in the viewer zone → a new key', async () => {
    await loadYearTeaser({ ...AUSTIN, vtz: 'America/New_York' }, NOW)
    await loadYearTeaser({ ...AUSTIN, vtz: 'America/New_York' }, new Date('2027-01-21T17:00:00Z'))
    expect(facts.builds).toBe(2)
    expect(new Set(store.sets.map((s) => s.key)).size).toBe(2)
  })

  it('the cached value holds only the engine part: no owned, no birth body, no viewer zone field', async () => {
    await loadYearTeaser({ ...AUSTIN, vtz: 'America/New_York' }, NOW)
    expect(Object.keys(decodeBlob<object>(store.sets[0].value)).sort()).toEqual([
      'preview',
      'serverToday',
      'tz',
    ])
    // 다음 사람(로그인 · 산 리포트 있음)은 hit 이어도 자기 owned 를 받는다.
    const hash = normalizeYearReportInput(
      {
        birthDate: '1992-03-14',
        birthTime: '08:30',
        birthTimeUnknown: false,
        gender: 'female',
        latitude: 30.2672,
        longitude: -97.7431,
        timezone: 'America/Chicago',
        birthCityUnknown: false,
      },
      'America/New_York',
      2027
    ).inputHash
    owner.session = { user: { id: 'user-A' } }
    owner.rows = [{ id: 'yr_done', inputHash: hash, status: 'completed' }]
    const r = await loadYearTeaser({ ...AUSTIN, vtz: 'America/New_York' }, NOW)
    if (r.kind !== 'ok') throw new Error(r.kind)
    expect(facts.builds).toBe(1)
    expect(r.owned).toEqual({ reportId: 'yr_done', hasAny: true })
  })

  it('no raw birth data in cache keys or cache logs (even when the cache read fails)', async () => {
    store.failGet = true
    const r = await loadYearTeaser({ ...AUSTIN, vtz: 'America/New_York' }, NOW)
    expect(r.kind).toBe('ok')
    expect(log.warn).toHaveBeenCalled()
    const logged = JSON.stringify([log.warn.mock.calls, log.error.mock.calls])
    const keys = JSON.stringify([store.gets, store.sets.map((s) => s.key)])
    for (const v of BIRTH_VALUES) {
      expect(logged).not.toContain(v)
      expect(keys).not.toContain(v)
    }
    for (const k of [...store.gets, ...store.sets.map((s) => s.key)]) expect(k).toMatch(KEY_RE)
  })

  it('the IP rate limit is unchanged: checked on every query load, hits included; blocked stays blocked', async () => {
    const q = { ...AUSTIN, vtz: 'America/New_York' }
    await loadYearTeaser(q, NOW)
    await loadYearTeaser(q, NOW)
    expect(rl.calls).toHaveLength(2)
    expect(rl.calls.every((k) => k.startsWith('year-teaser:'))).toBe(true)
    rl.allowed = false
    expect((await loadYearTeaser(q, NOW)).kind).toBe('rate-limited')
    expect(facts.builds).toBe(1)
  })

  it('degraded facts → error screen and nothing cached; the next load tries again', async () => {
    facts.degraded = true
    const q = { ...AUSTIN, vtz: 'America/New_York' }
    expect((await loadYearTeaser(q, NOW)).kind).toBe('error')
    expect(store.sets).toHaveLength(0)
    expect(log.error).toHaveBeenCalledWith(
      '[year-teaser] astro facts unavailable — preview not shown'
    )
    facts.degraded = false
    expect((await loadYearTeaser(q, NOW)).kind).toBe('ok')
    expect(facts.builds).toBe(2)
    expect(store.sets).toHaveLength(1)
  })

  it('two identical loads at once → one engine build', async () => {
    const q = { ...AUSTIN, vtz: 'America/New_York' }
    const [a, b] = await Promise.all([loadYearTeaser(q, NOW), loadYearTeaser(q, NOW)])
    expect(a.kind).toBe('ok')
    expect(b.kind).toBe('ok')
    expect(facts.builds).toBe(1)
  })

  it('no deploy tag → no cache reads or writes (every load computes)', async () => {
    delete process.env.VERCEL_GIT_COMMIT_SHA
    const q = { ...AUSTIN, vtz: 'America/New_York' }
    await loadYearTeaser(q, NOW)
    await loadYearTeaser(q, NOW)
    expect(store.gets).toHaveLength(0)
    expect(store.sets).toHaveLength(0)
    expect(facts.builds).toBe(2)
  })

  it('unknown birth time (Chicago, 1988-11-02) caches under its own key', async () => {
    const q = {
      date: '1988-11-02',
      tu: '1',
      lat: '41.8781',
      lng: '-87.6298',
      tz: 'America/Chicago',
      gender: 'male',
      vtz: 'America/Chicago',
    }
    const r = await loadYearTeaser(q, NOW)
    if (r.kind !== 'ok') throw new Error(r.kind)
    await loadYearTeaser({ ...AUSTIN, vtz: 'America/Chicago' }, NOW)
    expect(facts.builds).toBe(2)
    expect(store.sets[0].key).not.toBe(store.sets[1].key)
    expect(store.sets[0].key).toMatch(KEY_RE)
  })
})
