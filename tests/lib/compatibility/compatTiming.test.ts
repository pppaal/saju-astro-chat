/**
 * 궁합 == Timing == 블록의 순수 조각 (LEAN+ C3 · C6 · §6).
 *
 *  - luckPairTokens: 세운/월운 간지 × 그 사람 대운 기둥의 관계 토큰(천간 충·합, 지지 육합·충·형·
 *    반합, 같은 천간/지지/기둥). 판정어 없이 관계 이름만 싣는다.
 *  - formatSlowExactsByBody: 느린 행성 12개월 정확각을 천체마다 한 줄로(역행 통과 R, 첫 날짜 순,
 *    같은 각·같은 날짜의 대상은 'Sun/Uranus' 로 묶음, 시간 미상 쪽 빠른 점은 '~').
 *  - compatTimingCacheKey · compatYearsCacheKey / cachedCompatBlock: 키 grammar, 하루 TTL, 실패 섹션은
 *    60 s, 캐시 계층이 던져도 빌드 결과를 돌려준다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockGet, mockSet } = vi.hoisted(() => ({ mockGet: vi.fn(), mockSet: vi.fn() }))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: (...a: unknown[]) => mockGet(...a),
  cacheSet: (...a: unknown[]) => mockSet(...a),
  CACHE_TTL: { CALENDAR_DATA: 86_400 },
}))

import { luckPairTokens, formatSlowExactsByBody } from '@/lib/compatibility/compatTiming'
import {
  COMPAT_TIMING_FORMAT_VERSION,
  COMPAT_YEARS_FORMAT_VERSION,
  cachedCompatBlock,
  compatTimingCacheKey,
  compatYearsCacheKey,
} from '@/lib/compatibility/compatTimingCache'
import type { ExactHit } from '@/lib/destiny/skyScan'

const P = (s: string) => ({ stem: s[0], branch: s[1] })

describe('luckPairTokens — annual/month pillar × that person’s daeun pillar', () => {
  it('P2 A: 丙午 × daeun 壬午 → stem clash + branch self-punishment, same branch', () => {
    expect(luckPairTokens(P('丙午'), P('壬午'), 'en')).toEqual([
      '丙壬 clash',
      '午午 punishment,same branch',
    ])
  })

  it('P2 A: 丁未 × daeun 壬午 → stem combine + branch union', () => {
    expect(luckPairTokens(P('丁未'), P('壬午'), 'en')).toEqual(['丁壬 combine', '未午 union'])
  })

  it('P1 B: 丙午 × daeun 丙寅 → half-trine + same stem', () => {
    const t = luckPairTokens(P('丙午'), P('丙寅'), 'en')
    expect(t).toContain('午寅 half-trine')
    expect(t).toContain('丙丙 same stem')
  })

  it('KO labels are the Korean relation names; no verdict words in either language', () => {
    const ko = luckPairTokens(P('丙午'), P('壬午'), 'ko')
    expect(ko[0]).toBe('丙壬 충')
    for (const lang of ['en', 'ko'] as const) {
      for (const [a, b] of [
        ['丙午', '壬午'],
        ['丁未', '壬午'],
        ['庚子', '戊戌'],
        ['甲辰', '甲辰'],
      ]) {
        const s = luckPairTokens(P(a), P(b), lang).join(' ')
        expect(s).not.toMatch(/good|bad|lucky|favorable|auspicious|길|흉/i)
      }
    }
  })

  it('no relation → empty list (the caller prints nothing for that daeun)', () => {
    expect(luckPairTokens(P('甲子'), P('丙寅'), 'en')).toEqual([])
  })
})

describe('formatSlowExactsByBody — one line per slow body, all exact dates', () => {
  const hit = (
    body: string,
    aspect: ExactHit['aspect'],
    target: string,
    ymd: string,
    retro = false,
    varies = false
  ): ExactHit => ({
    body,
    aspect,
    target,
    varies,
    instantMs: Date.parse(`${ymd}T12:00:00Z`),
    ymd,
    retro,
  })

  it('groups by body in slow-body order, keeps R passes, merges same-date targets, ~ on varying points', () => {
    const lines = formatSlowExactsByBody(
      [
        hit('Saturn', 'conjunction', 'Venus', '2027-02-24'),
        hit('Jupiter', 'square', 'PartOfFortune', '2027-02-01', true),
        hit('Jupiter', 'sextile', 'MC', '2027-02-05', true),
        hit('Jupiter', 'square', 'PartOfFortune', '2027-06-20'),
        hit('Jupiter', 'sextile', 'MC', '2027-06-17'),
        hit('Jupiter', 'trine', 'Sun', '2027-09-02'),
        hit('Jupiter', 'trine', 'Uranus', '2027-09-02'),
        hit('True Node', 'conjunction', 'Mercury', '2027-10-04', false, true),
      ],
      'en'
    )
    expect(lines).toEqual([
      '  Jupiter(t): [square] Fortune 2027-02-01 R, 2027-06-20 · [sextile] MC 2027-02-05 R, 2027-06-17 · [trine] Sun/Uranus 2027-09-02',
      '  Saturn(t): [conjunction] Venus 2027-02-24',
      '  Node(t): [conjunction] ~Mercury 2027-10-04',
    ])
  })

  it('every printed date is a full YYYY-MM-DD; empty input → no lines', () => {
    expect(formatSlowExactsByBody([], 'en')).toEqual([])
    const ko = formatSlowExactsByBody([hit('Pluto', 'square', 'True Node', '2027-03-25')], 'ko')
    expect(ko).toHaveLength(1)
    expect(ko[0]).toMatch(/2027-03-25$/)
    expect(ko[0]).not.toMatch(/Pluto|square/)
  })
})

describe('compatTimingCache — keys and TTL', () => {
  const person = {
    date: '1995-03-10',
    time: '12:00',
    gender: 'female',
    timeZone: 'America/Los_Angeles',
    latitude: 34.05,
    longitude: -118.24,
    timeUnknown: true,
    cityUnknown: true,
  }
  const other = {
    ...person,
    date: '1992-07-21',
    time: '19:45',
    gender: 'male',
    timeUnknown: false,
    cityUnknown: false,
    timeZone: 'Europe/London',
    latitude: 51.5,
    longitude: -0.13,
  }

  beforeEach(() => {
    mockGet.mockReset()
    mockSet.mockReset()
  })

  it('key = compat:<block>:<vN>:<engine>:<lang>:<src + love>:<fpA>|<fpB>:<viewerTz>:<localDate>', () => {
    const k = compatTimingCacheKey({
      lang: 'en',
      saju: true,
      astro: true,
      love: true,
      a: person,
      b: other,
      viewerTz: 'America/Los_Angeles',
      localDate: '2026-12-06',
    })
    expect(COMPAT_TIMING_FORMAT_VERSION).toBe('v8')
    expect(k).toMatch(
      /^compat:timing:v8:[^:]+:en:s11l1:1995-03-10\|12:00\|female\|America\/Los_Angeles\|34\.05\|-118\.24\|tU\|cU\|1992-07-21\|19:45\|male\|Europe\/London\|51\.5\|-0\.13\|tK\|cK:America\/Los_Angeles:2026-12-06$/
    )
    // 다음 날·다른 시계·소스·언어·연애 신호를 싣는지는 다른 키.
    const base = {
      lang: 'en' as const,
      saju: true,
      astro: true,
      love: true,
      a: person,
      b: other,
      viewerTz: 'America/Los_Angeles',
      localDate: '2026-12-06',
    }
    expect(compatTimingCacheKey({ ...base, localDate: '2026-12-07' })).not.toBe(k)
    expect(compatTimingCacheKey({ ...base, viewerTz: 'Asia/Seoul' })).not.toBe(k)
    expect(compatTimingCacheKey({ ...base, astro: false })).not.toBe(k)
    expect(compatTimingCacheKey({ ...base, lang: 'ko' })).not.toBe(k)
    expect(compatTimingCacheKey({ ...base, love: false })).not.toBe(k)
    // 커플 해마다 블록은 같은 규칙의 다른 키(제 포맷 버전을 가진다).
    expect(COMPAT_YEARS_FORMAT_VERSION).toBe('v7')
    // 성별을 받지 못한 사람은 기본값과 계산이 같아도 다른 글을 받는다.
    const unsexed = { ...base, b: { ...other, sexUnknown: true } }
    expect(compatYearsCacheKey(unsexed)).not.toBe(compatYearsCacheKey(base))
    expect(compatYearsCacheKey({ ...base, married: true })).not.toBe(compatYearsCacheKey(base))
    expect(compatYearsCacheKey(base)).toBe(k.replace('compat:timing:v8:', 'compat:years:v7:'))
  })

  it('hit returns the cached text without building', async () => {
    mockGet.mockResolvedValue('== Timing (cached) ==')
    const build = vi.fn()
    expect(await cachedCompatBlock('k1', build)).toBe('== Timing (cached) ==')
    expect(build).not.toHaveBeenCalled()
  })

  it('miss builds once, stores for a day; a degraded build is stored for 60 s', async () => {
    mockGet.mockResolvedValue(null)
    mockSet.mockResolvedValue(true)
    expect(await cachedCompatBlock('k2', async () => ({ text: 'T', degraded: false }))).toBe('T')
    expect(mockSet).toHaveBeenCalledWith('k2', 'T', 86_400)
    expect(await cachedCompatBlock('k3', async () => ({ text: 'D', degraded: true }))).toBe('D')
    expect(mockSet).toHaveBeenCalledWith('k3', 'D', 60)
  })

  it('a failing cache layer never blocks the build; concurrent misses share one build', async () => {
    mockGet.mockRejectedValue(new Error('redis down'))
    mockSet.mockRejectedValue(new Error('redis down'))
    const build = vi.fn(async () => ({ text: 'T', degraded: false }))
    const [a, b] = await Promise.all([
      cachedCompatBlock('k4', build),
      cachedCompatBlock('k4', build),
    ])
    expect([a, b]).toEqual(['T', 'T'])
    expect(build).toHaveBeenCalledTimes(1)
  })
})
