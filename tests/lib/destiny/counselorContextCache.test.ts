import '../../helpers/rulesForm'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const mockCacheGet = vi.fn()
const mockCacheSet = vi.fn()
const mockBuildDestinyContext = vi.fn()

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: (...args: unknown[]) => mockCacheGet(...args),
  cacheSet: (...args: unknown[]) => mockCacheSet(...args),
  CACHE_TTL: {
    TAROT_READING: 60 * 60 * 24,
    CALENDAR_DATA: 60 * 60 * 24,
    NATAL_CHART: 60 * 60 * 24 * 30,
  },
}))

vi.mock('@/lib/destiny/counselorContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/destiny/counselorContext')>()),
  buildDestinyContext: (...args: unknown[]) => mockBuildDestinyContext(...args),
}))

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { counselorNeedsDays, ensureCounselorContext } from '@/lib/destiny/counselorContextCache'

const fullBody = {
  birthDate: '1990-05-15',
  birthTime: '08:30',
  gender: 'female',
  timezone: 'Asia/Seoul',
  latitude: 37.5665,
  longitude: 126.978,
  userTimezone: 'Asia/Seoul',
}

describe('ensureCounselorContext (운명상담사 컨텍스트 캐시)', () => {
  beforeEach(() => {
    mockCacheGet.mockReset()
    mockCacheSet.mockReset()
    mockBuildDestinyContext.mockReset()
    mockCacheSet.mockResolvedValue(true)
  })

  it('캐시 hit(stable+daily) → 빌드 없이 캐시값 반환', async () => {
    mockCacheGet.mockImplementation(async (key: string) =>
      key.includes(':stable:') ? 'STABLE_CACHED' : 'DAILY_CACHED'
    )
    const result = await ensureCounselorContext(fullBody, 'user-1', 'ko')
    expect(result).toEqual({ stableContext: 'STABLE_CACHED', dailyContext: 'DAILY_CACHED' })
    expect(mockBuildDestinyContext).not.toHaveBeenCalled()
    expect(mockCacheSet).not.toHaveBeenCalled()
  })

  it('캐시 miss → 빌드 + 캐시 저장 + 반환', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 'BUILT_STABLE', daily: 'BUILT_DAILY' })

    const result = await ensureCounselorContext(fullBody, 'user-2', 'ko')

    expect(mockBuildDestinyContext).toHaveBeenCalledTimes(1)
    expect(result.dailyContext).toBe('BUILT_DAILY')
    // stableContext 는 <birth_data> 래퍼 + Meta + 빌드 본문.
    expect(result.stableContext).toContain('<birth_data>')
    expect(result.stableContext).toContain('</birth_data>')
    expect(result.stableContext).toContain('BUILT_STABLE')
    expect(result.stableContext).toContain('[Meta]')
    expect(result.stableContext).toContain('birthDate: 1990-05-15')
    expect(result.stableContext).toContain('gender: F')
    // 두 개 캐시 저장 (stable 30d, daily 1d)
    expect(mockCacheSet).toHaveBeenCalledTimes(2)
    // 정상 빌드 → 정본 TTL(30d/1d) 로 저장.
    const ttls = mockCacheSet.mock.calls.map((c) => c[2] as number)
    expect(ttls).toContain(60 * 60 * 24 * 30) // NATAL_CHART 30d
    expect(ttls).toContain(60 * 60 * 24) // CALENDAR_DATA 1d
  })

  it('빌드 throw → degraded 컨텍스트를 짧은 네거티브 TTL(60s)로만 저장 (30일 고착 방지)', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockRejectedValue(new Error('engine boom'))

    const result = await ensureCounselorContext(fullBody, 'user-fail', 'ko')

    // 이번 요청은 차트 없는 컨텍스트로라도 응답(신규 500 없음).
    expect(result.stableContext).toContain('<birth_data>')
    // 두 캐시 모두 60초 TTL — 1분 뒤 다음 요청이 정상 빌드를 재시도한다.
    expect(mockCacheSet).toHaveBeenCalledTimes(2)
    for (const call of mockCacheSet.mock.calls) {
      expect(call[2]).toBe(60)
    }
  })

  it('부분 실패(degraded:true, 예: astro throw) → 네거티브 TTL(60s) 로만 저장', async () => {
    mockCacheGet.mockResolvedValue(null)
    // 빌드는 성공하지만 astro 섹션 실패로 degraded 표시(사주만 남음).
    mockBuildDestinyContext.mockResolvedValue({
      stable: 'SAJU_ONLY',
      daily: '',
      degraded: true,
    })

    await ensureCounselorContext(fullBody, 'user-degraded', 'ko')

    expect(mockCacheSet).toHaveBeenCalledTimes(2)
    for (const call of mockCacheSet.mock.calls) {
      expect(call[2]).toBe(60)
    }
  })

  it('stable 캐시 키에 lang/userId 포함, daily 키엔 날짜키 추가', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    await ensureCounselorContext(fullBody, 'user-keys', 'en')

    const getKeys = mockCacheGet.mock.calls.map((c) => c[0] as string)
    const stableKey = getKeys.find((k) => k.includes(':stable:'))!
    const dailyKey = getKeys.find((k) => k.includes(':daily:'))!
    expect(stableKey).toContain(':en:')
    expect(stableKey).toContain('user-keys')
    expect(stableKey).toContain(':v34:')
    expect(dailyKey).toContain(':v34:')
    expect(dailyKey).toContain(':en:')
    // stable 키 끝은 출생 tz 의 해(평생 지도의 해마다 표 창), daily 키 끝은 날짜키(YYYY-M-D).
    expect(stableKey).toMatch(/:y\d{4}$/)
    expect(dailyKey).toMatch(/:\d{4}-\d{1,2}-\d{1,2}$/)
  })

  // 하루하루의 표와 행성만의 줄은 daily 와 한 값에 담겼다가 따로 돌아온다 — 캐시에서 읽은 값도 새로 지은 값과 같다.
  it('day tables and planet lines: stored with the day, handed back apart, the same from the cache', async () => {
    const store = new Map<string, unknown>()
    mockCacheGet.mockImplementation(async (key: string) => store.get(key) ?? null)
    mockCacheSet.mockImplementation(async (key: string, value: unknown) => {
      store.set(key, value)
      return true
    })
    mockBuildDestinyContext.mockResolvedValue({
      stable: 's',
      daily: '## TIMING\nrow',
      dayTables: '## DAILY\n2026-12-26 row',
      skyDetail: '## PLANETS IN DETAIL\neclipses: row',
    })
    const built = await ensureCounselorContext(fullBody, 'user-split', 'en')
    expect(built).toMatchObject({
      dailyContext: '## TIMING\nrow',
      dayTables: '## DAILY\n2026-12-26 row',
      skyDetail: '## PLANETS IN DETAIL\neclipses: row',
    })
    const cached = await ensureCounselorContext(fullBody, 'user-split', 'en')
    expect(mockBuildDestinyContext).toHaveBeenCalledTimes(1)
    expect(cached).toEqual(built)
  })

  it('mixed tz: Seoul birth viewed from LA → today = Seoul date; the viewer date rides along', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    // 2026-12-07T03:00Z = 서울 2026-12-07 12:00 · LA 2026-12-06 19:00 (大雪 02:52Z 직후).
    await ensureCounselorContext(
      { ...fullBody, userTimezone: 'America/Los_Angeles' },
      'user-mixed',
      'en',
      { saju: true, astro: true },
      new Date('2026-12-07T03:00:00Z')
    )
    const dailyKey = mockCacheGet.mock.calls
      .map((c) => c[0] as string)
      .find((k) => k.includes(':daily:') && k.includes('user-mixed'))!
    expect(dailyKey.endsWith(':2026-12-7~v2026-12-6')).toBe(true)
    const call = mockBuildDestinyContext.mock.calls.at(-1)!
    expect((call[1] as Date).toISOString()).toBe('2026-12-07T12:00:00.000Z')
    expect(call[5]).toEqual({
      tz: 'America/Los_Angeles',
      day: { year: 2026, month: 12, day: 6 },
    })
  })

  it('same civil date in both tz → no viewer clause, no viewer suffix in the key', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    // 2026-12-07T20:00Z = 서울 12-08 05:00 · 도쿄 12-08 05:00.
    await ensureCounselorContext(
      { ...fullBody, userTimezone: 'Asia/Tokyo' },
      'user-same',
      'en',
      { saju: true, astro: true },
      new Date('2026-12-07T20:00:00Z')
    )
    const dailyKey = mockCacheGet.mock.calls
      .map((c) => c[0] as string)
      .find((k) => k.includes(':daily:') && k.includes('user-same'))!
    expect(dailyKey.endsWith(':2026-12-8')).toBe(true)
    expect(mockBuildDestinyContext.mock.calls.at(-1)![5]).toBeUndefined()
  })

  it('injectable now → the daily key and the built day follow it (birth tz date)', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    // 2026-12-07T03:00Z = 서울 2026-12-07 12:00.
    await ensureCounselorContext(
      fullBody,
      'user-now',
      'en',
      { saju: true, astro: true },
      new Date('2026-12-07T03:00:00Z')
    )
    const dailyKey = mockCacheGet.mock.calls
      .map((c) => c[0] as string)
      .find((k) => k.includes(':daily:') && k.includes('user-now'))!
    expect(dailyKey.endsWith(':2026-12-7')).toBe(true)
    const queryDate = mockBuildDestinyContext.mock.calls.at(-1)?.[1] as Date
    expect(queryDate.toISOString()).toBe('2026-12-07T12:00:00.000Z')
  })

  it('키가 엔진 버전 묶음(ENGINE_VERSION_TAG)을 접는다 — 엔진이 올라가면 키가 저절로 바뀐다 (E14)', async () => {
    const {
      ENGINE_VERSION_TAG,
      SAJU_ENGINE_VERSION,
      CALENDAR_ENGINE_VERSION,
      NATAL_CHART_CACHE_VERSION,
      TRANSIT_CHART_CACHE_VERSION,
      HELLENISTIC_CACHE_VERSION,
    } = await import('@/lib/cache/engineVersions')
    expect(ENGINE_VERSION_TAG).toBe(
      `s${SAJU_ENGINE_VERSION}.c${CALENDAR_ENGINE_VERSION}.n${NATAL_CHART_CACHE_VERSION}` +
        `.t${TRANSIT_CHART_CACHE_VERSION}.h${HELLENISTIC_CACHE_VERSION}`
    )
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    await ensureCounselorContext(fullBody, 'user-tag', 'ko')

    const getKeys = mockCacheGet.mock.calls.map((c) => c[0] as string)
    const stableKey = getKeys.find((k) => k.includes(':stable:'))!
    const dailyKey = getKeys.find((k) => k.includes(':daily:'))!
    expect(stableKey).toContain(`:${ENGINE_VERSION_TAG}:`)
    expect(dailyKey).toContain(`:${ENGINE_VERSION_TAG}:`)
  })

  it('CACHE_VERSIONING.md · engineVersions 주석의 현재 값이 코드와 같다(D31 — v13 에 멈춰 있었다)', async () => {
    const { ENGINE_VERSION_TAG, CALENDAR_ENGINE_VERSION } =
      await import('@/lib/cache/engineVersions')
    const { readFileSync } = await import('node:fs')
    const doc = readFileSync('src/lib/cache/CACHE_VERSIONING.md', 'utf8')
    expect(doc).toContain(`\`'${CALENDAR_ENGINE_VERSION}'\` today`)
    expect(doc).toContain(`e.g. \`${ENGINE_VERSION_TAG}\``)
    const src = readFileSync('src/lib/cache/engineVersions.ts', 'utf8')
    expect(src).toContain(`예: '${ENGINE_VERSION_TAG}'(현재 값)`)
  })

  it('부분 hit(stable만) → 다시 빌드 (둘 다 있어야 hit)', async () => {
    mockCacheGet.mockImplementation(async (key: string) =>
      key.includes(':stable:') ? 'ONLY_STABLE' : null
    )
    mockBuildDestinyContext.mockResolvedValue({ stable: 'rebuilt', daily: 'rebuilt-daily' })
    const result = await ensureCounselorContext(fullBody, 'user-3', 'ko')
    expect(mockBuildDestinyContext).toHaveBeenCalledTimes(1)
    expect(result.dailyContext).toBe('rebuilt-daily')
  })

  it('birthTimeUnknown → 시간 미상 가드 문구 + tU 키', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    const body = { ...fullBody, birthTimeUnknown: true }
    const result = await ensureCounselorContext(body, 'user-4', 'ko')
    expect(result.stableContext).toContain('시간 미상')
    expect(result.stableContext).toContain('birthTimeUnknown: true')
    const stableKey = mockCacheGet.mock.calls
      .map((c) => c[0] as string)
      .find((k) => k.includes(':stable:'))!
    expect(stableKey).toContain(':tU:')
  })

  it('birthTime 없으면 hourUnknown 취급', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    const { birthTime, ...noTime } = fullBody
    const result = await ensureCounselorContext(noTime, 'user-5', 'ko')
    expect(result.stableContext).toContain('birthTimeUnknown: true')
  })

  it('birthCityUnknown → 출생지 미상 가드 + location 미상 + cU 키', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    const body = { ...fullBody, birthCityUnknown: true }
    const result = await ensureCounselorContext(body, 'user-6', 'ko')
    expect(result.stableContext).toContain('출생지 미상')
    expect(result.stableContext).toContain('location: 미상')
    expect(result.stableContext).toContain('birthCityUnknown: true')
    const stableKey = mockCacheGet.mock.calls
      .map((c) => c[0] as string)
      .find((k) => k.includes(':stable:'))!
    expect(stableKey).toContain(':cU:')
  })

  it('EN 세션 → Meta 가드/미상 태그가 영어, 한국어(Hangul) 누수 없음', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 'BODY', daily: 'd' })
    const body = { ...fullBody, birthTimeUnknown: true, birthCityUnknown: true }
    const result = await ensureCounselorContext(body, 'user-en', 'en')
    // 영어 가드 + unknown 태그
    // B4: 시주·시주 관계·앵글·하우스만 가린다 — 일진과 년/월/일주 관계는 유효.
    // 출생일 안에서 일주가 바뀌면(서울 23:32 子初換日) 그 기둥은 '사용 가능'에서 빠지고 대안이 붙는다.
    expect(result.stableContext).toContain(
      '# Birth time unknown — hour pillar, hour-based relations, ASC, MC and houses are masked; iljin and its relations to year/month'
    )
    expect(result.stableContext).not.toContain('do not cite hour pillar / iljin')
    expect(result.stableContext).toContain('Birth city unknown')
    expect(result.stableContext).toContain('location: unknown')
    expect(result.stableContext).toContain('birthTime: unknown')
    // 캐시 레이어가 붙이는 Meta/가드 부분(빌드 본문 BODY 제외)에 Hangul 0.
    const metaOnly = result.stableContext.replace('BODY', '')
    expect(/[가-힣]/.test(metaOnly)).toBe(false)
  })

  it('lat/lng/tz 모두 없으면 cityUnknown 추론', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    const body = { birthDate: '2000-01-01', birthTime: '12:00', gender: 'male' }
    const result = await ensureCounselorContext(body, 'user-7', 'ko')
    expect(result.stableContext).toContain('birthCityUnknown: true')
  })

  it('gender 미지정 → 기본값을 사실로 적지 않고, 무엇이 짐작인지 한 줄', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    const { gender, ...noGender } = fullBody
    const ko = (await ensureCounselorContext(noGender, 'user-8', 'ko')).stableContext
    expect(ko).toContain('gender: 미상')
    expect(ko).toContain('# 성별 미상 — 대운(10년 칸)과 배우자 십성은 남자로 놓고 센 것')
    const en = (await ensureCounselorContext(noGender, 'user-8', 'en')).stableContext
    expect(en).toContain('gender: unknown')
    expect(en).toContain('# Sex not given — the ten-year cycles and the partner star are counted')
    expect(ko + en).not.toMatch(/gender: [MF]\b/)
    // 받은 사람에게는 그 줄이 없다.
    const known = (await ensureCounselorContext(fullBody, 'user-8', 'en')).stableContext
    expect(known).toMatch(/gender: [MF] \|/)
    expect(known).not.toContain('Sex not given')
    // 점성만이면 성별로 정해지는 것이 없다.
    const astroOnly = { saju: false, astro: true }
    const astro = await ensureCounselorContext(noGender, 'user-8', 'en', astroOnly)
    expect(astro.stableContext).not.toContain('Sex not given')
  })

  it('성별을 받지 못한 사람 → 계산은 기본값, 고른 때를 위해 표시하고 캐시 키도 따로', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    const { gender, ...noGender } = fullBody
    const key = () => {
      const got = mockCacheGet.mock.calls.map((c) => c[0] as string)
      mockCacheGet.mockClear()
      return got.find((k) => k.includes(':daily:'))
    }
    await ensureCounselorContext(noGender, 'user-8', 'ko')
    expect(mockBuildDestinyContext.mock.calls.at(-1)![0]).toMatchObject({
      gender: 'male',
      genderUnknown: true,
    })
    const unknown = key()
    await ensureCounselorContext({ ...fullBody, gender: 'male' }, 'user-8', 'ko')
    expect(mockBuildDestinyContext.mock.calls.at(-1)![0]).toMatchObject({
      gender: 'male',
      genderUnknown: false,
    })
    expect(key()).not.toBe(unknown)
  })

  it('빌드 throw 시 graceful — 본문 없이 birth_data 만, 캐시는 그대로 저장', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockRejectedValue(new Error('ephemeris boom'))
    const result = await ensureCounselorContext(fullBody, 'user-9', 'ko')
    expect(result.stableContext).toContain('<birth_data>')
    expect(result.stableContext).toContain('[Meta]')
    // 빌드 실패라 daily 본문은 빈 문자열
    expect(result.dailyContext).toBe('')
    // 실패해도 (빈)컨텍스트 캐시 저장은 수행
    expect(mockCacheSet).toHaveBeenCalledTimes(2)
  })

  it('location 태그는 lat/lng 4자리 반올림', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    const result = await ensureCounselorContext(fullBody, 'user-10', 'ko')
    expect(result.stableContext).toContain('37.5665,126.9780')
  })

  it('동시 콜드 miss 2건(warm+realtime) → 빌드는 1회만(single-flight), 같은 결과 공유', async () => {
    mockCacheGet.mockResolvedValue(null)
    // 빌드를 지연시켜 두 호출이 확실히 겹치게 한다.
    let resolveBuild!: (v: { stable: string; daily: string }) => void
    mockBuildDestinyContext.mockImplementation(
      () => new Promise((res) => (resolveBuild = res as typeof resolveBuild))
    )

    const p1 = ensureCounselorContext(fullBody, 'user-sf', 'ko')
    const p2 = ensureCounselorContext(fullBody, 'user-sf', 'ko')
    // 두 번째 호출이 캐시 조회를 끝내고 in-flight 에 합류할 시간을 준다.
    await new Promise((r) => setTimeout(r, 0))
    resolveBuild({ stable: 'ONCE', daily: 'ONCE_DAILY' })

    const [r1, r2] = await Promise.all([p1, p2])
    expect(mockBuildDestinyContext).toHaveBeenCalledTimes(1)
    expect(r1).toEqual(r2)
    expect(r1.dailyContext).toBe('ONCE_DAILY')
    // 캐시 저장도 1회 빌드분(stable+daily 2건)만.
    expect(mockCacheSet).toHaveBeenCalledTimes(2)
  })

  it('single-flight 는 키가 다르면(다른 사용자) 각자 빌드', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
    await Promise.all([
      ensureCounselorContext(fullBody, 'user-a', 'ko'),
      ensureCounselorContext(fullBody, 'user-b', 'ko'),
    ])
    expect(mockBuildDestinyContext).toHaveBeenCalledTimes(2)
  })

  it('single-flight 빌드가 끝나면 다음 호출은 새로 진행(맵 정리)', async () => {
    mockCacheGet.mockResolvedValue(null)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's1', daily: 'd1' })
    await ensureCounselorContext(fullBody, 'user-cleanup', 'ko')
    mockBuildDestinyContext.mockResolvedValue({ stable: 's2', daily: 'd2' })
    const second = await ensureCounselorContext(fullBody, 'user-cleanup', 'ko')
    // 두 번째 호출은 캐시 miss 시 새 빌드를 돈다(끝난 promise 재사용 금지).
    expect(mockBuildDestinyContext).toHaveBeenCalledTimes(2)
    expect(second.dailyContext).toBe('d2')
  })
})

describe("ensureCounselorContext — '오늘'은 출생 tz 의 날짜 하나(한 시계), 출생 tz 는 resolveViewerTimezone 규칙(F5)", () => {
  // 2026-11-24 20:00 UTC = 뉴욕 11-24 15:00, 서울 11-25 05:00 — 두 날짜가 갈린다.
  const AT = new Date('2026-11-24T20:00:00Z')
  const NY_NOON = Date.UTC(2026, 10, 24, 12)
  const SEOUL_NOON = Date.UTC(2026, 10, 25, 12)
  const nyBirth = {
    birthDate: '1990-05-15',
    birthTime: '08:30',
    gender: 'female',
    latitude: 40.7128,
    longitude: -74.006,
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(AT)
    mockCacheGet.mockReset()
    mockCacheSet.mockReset()
    mockBuildDestinyContext.mockReset()
    mockCacheGet.mockResolvedValue(null)
    mockCacheSet.mockResolvedValue(true)
    mockBuildDestinyContext.mockResolvedValue({ stable: 's', daily: 'd' })
  })
  afterEach(() => vi.useRealTimers())

  const lastBuild = () => {
    const [birth, now, , userTz] = mockBuildDestinyContext.mock.calls.at(-1)!
    return { birth: birth as { timezone: string }, now: (now as Date).getTime(), userTz }
  }
  const dailyKey = () =>
    mockCacheGet.mock.calls.map((c) => c[0] as string).find((k) => k.includes(':daily:'))!

  it('뉴욕 출생 tz + 기기 tz 없음 → 뉴욕 오늘(서울 아님)', async () => {
    await ensureCounselorContext({ ...nyBirth, timezone: 'America/New_York' }, 'u-ny1', 'en')
    const b = lastBuild()
    expect(b.now).toBe(NY_NOON)
    expect(b.userTz).toBe('America/New_York')
    expect(dailyKey().endsWith(':America/New_York:2026-11-24')).toBe(true)
  })

  it('tz 없이 뉴욕 좌표만 → 출생 tz·오늘 모두 뉴욕 (예전엔 서울 존·서울 날짜)', async () => {
    const res = await ensureCounselorContext(nyBirth, 'u-ny2', 'en')
    const b = lastBuild()
    expect(b.birth.timezone).toBe('America/New_York')
    expect(b.now).toBe(NY_NOON)
    expect(res.stableContext).toContain('timezone: America/New_York')
  })

  it('기기 tz 가 달라도 오늘은 출생 tz 날짜 — 기기 날짜(서울 11-25)는 viewer 로 병기·키에 포함', async () => {
    await ensureCounselorContext(
      { ...nyBirth, timezone: 'America/New_York', userTimezone: 'Asia/Seoul' },
      'u-ny3',
      'en'
    )
    expect(lastBuild().now).toBe(NY_NOON)
    expect(lastBuild().now).not.toBe(SEOUL_NOON)
    expect(mockBuildDestinyContext.mock.calls.at(-1)![5]).toEqual({
      tz: 'Asia/Seoul',
      day: { year: 2026, month: 11, day: 25 },
    })
    expect(dailyKey().endsWith(':Asia/Seoul:2026-11-24~v2026-11-25')).toBe(true)
  })

  it('tz·좌표·기기 tz 모두 없으면 기준 존(서울) — 출생지 미상', async () => {
    const { latitude: _la, longitude: _lo, ...noPlace } = nyBirth
    void _la
    void _lo
    await ensureCounselorContext(noPlace, 'u-none', 'en')
    const b = lastBuild()
    expect(b.birth.timezone).toBe('Asia/Seoul')
    expect(b.now).toBe(SEOUL_NOON)
  })
})

describe('counselorNeedsDays — when a turn carries the day-by-day tables', () => {
  const at = (iso: string) => new Date(iso)

  it('a question about single days, or a month whose last days are inside the 14-day window', () => {
    const now = at('2026-12-26T12:00:00Z')
    expect(counselorNeedsDays(fullBody, ['Which day should I sign?'], now)).toBe(true)
    expect(counselorNeedsDays(fullBody, ['How is December for me?'], now)).toBe(true)
    expect(counselorNeedsDays(fullBody, ['12월은 어때요?'], now)).toBe(true)
    // 표 밖까지 이어지는 달은 제 표(## MONTH DAYS)를 받는다.
    expect(counselorNeedsDays(fullBody, ['How is March 2027 for me?'], now)).toBe(false)
    expect(
      counselorNeedsDays(fullBody, ['How is December for me?'], at('2026-12-02T12:00:00Z'))
    ).toBe(false)
    expect(counselorNeedsDays(fullBody, ['Should I change careers?'], now)).toBe(false)
  })
})
