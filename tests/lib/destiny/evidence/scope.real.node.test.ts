/**
 * The block that says what is here and what is not. Every span it names is read again from the tables that are
 * really sent; the counselor must be able to tell the eight states apart by fixed words.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { buildRawTables } = await import('@/lib/destiny/rawTables/person')
const { buildCoupleRawTables } = await import('@/lib/compatibility/coupleRawTables')
type Lang = 'ko' | 'en'

const NOW = new Date('2026-12-30T03:00:00Z')
const BOTH = { saju: true, astro: true }
// Made-up people.
const MINA = {
  ...{ birthDate: '1990-04-18', birthTime: '08:20', birthTimeUnknown: false },
  ...{ birthCityUnknown: false, sex: 'female' as const },
  ...{ timeZone: 'Asia/Seoul', latitude: 37.57, longitude: 126.98 },
}
const JUNO = { ...MINA, birthDate: '1988-02-03', sex: 'male' as const, birthTimeUnknown: true }
const ARI = { ...MINA, birthDate: '2001-11-30', birthCityUnknown: true, sex: null }
type Person = typeof MINA | typeof JUNO | typeof ARI

const tablesOf = async (person: Person, lang: Lang, sources = BOTH, now = NOW) =>
  (
    await buildRawTables(person as Parameters<typeof buildRawTables>[0], {
      ...{ now, viewerTimeZone: 'Asia/Seoul', lang, sources, ziwei: true },
      evidence: 0,
    })
  ).tables
type Tables = Awaited<ReturnType<typeof tablesOf>>
const text = (tables: Tables, name: string) => tables.find((t) => t.name === name)?.text ?? ''
const rows = (tables: Tables, name: string) => text(tables, name).split('\n').slice(1)
const scopeOf = async (person: Person, lang: Lang, sources = BOTH) =>
  text(await tablesOf(person, lang, sources), 'scope').split('\n')

/** 여덟 상태의 말 — 한 줄이 하나씩 연다. */
const STATES = {
  ko: ['계산 결과 있음', '해당하는 신호 없음', '기간 범위 밖', '계산하지 않음', '계산 실패'],
  en: ['Calculated', 'No such signal', 'Outside the range', 'Not calculated', 'Calculation failed'],
}
const NO_TIME = { ko: '생시 불명으로 사용할 수 없음', en: 'Cannot be used, birth time unknown' }
const TOO_LITTLE = { ko: '정보 부족', en: 'Not enough information' }
const POLICY = { ko: '정책상 사용 제한', en: 'Limited by policy' }
const states = (lines: string[]) =>
  lines.filter((l) => l.includes(': ')).map((l) => l.split(':')[0])

describeRealEphemeris('what is here and what is not', () => {
  it('says it in eight short lines, Korean', async () => {
    expect(await scopeOf(MINA, 'ko')).toEqual([
      '[자료의 범위] 없는 것은 스스로 세지 않음',
      '계산 결과 있음: 세운 1990~2080, 월운과 유월 2026-06~2028-12, 일진 2026-12-30~2027-02-07, 유년 2026~2036, 트랜짓 2026-06~2029-12, 질문 앞의 표',
      "해당하는 신호 없음: '-'나 '없음'. 세었는데 없었음",
      '기간 범위 밖: 위 기간을 벗어난 때',
      '계산하지 않음: 여기 없는 사람의 차트, 하루 중의 시각, 자미두수의 날, 정확히 닿지 않는 트랜짓, 질문 앞에 없으면 빠른 행성의 트랜짓, 일식, 월식',
      "계산 실패: '이번에 계산하지 못한 자료'로 적힌 것",
      '정책상 사용 제한: 지시에서 말하지 않기로 한 것',
      '날짜는 묻는 사람이 지금 있는 곳, 출생은 태어난 곳의 시계',
    ])
  }, 60_000)
  it('and the same in English', async () => {
    expect(await scopeOf(MINA, 'en')).toEqual([
      "[WHAT IS HERE AND WHAT IS NOT] never work out what isn't here",
      'Calculated: saju years 1990~2080, saju and Zi Wei months 2026-06~2028-12, days 2026-12-30~2027-02-07, Zi Wei years 2026~2036, transits 2026-06~2029-12, tables just before the question',
      "No such signal: '-' or 'none'. Checked, and there was none",
      'Outside the range: any other time',
      "Not calculated: the chart of anyone who isn't here, times of day, Zi Wei days, transits that never become exact, fast-planet transits and eclipses unless just before the question",
      "Calculation failed: whatever is listed as 'Could not be calculated this time'",
      'Limited by policy: what your instructions rule out',
      'Dates follow the place where the person asking is now, births the place of birth',
    ])
  }, 60_000)

  it.each(['ko', 'en'] as const)(
    'the eight states have eight different words, %s',
    async (lang) => {
      const all = [STATES, NO_TIME, TOO_LITTLE, POLICY].flatMap((x) => x[lang])
      expect(new Set(all).size).toBe(8)
      expect(states(await scopeOf(MINA, lang))).toEqual([...STATES[lang], POLICY[lang]])
      expect(states(await scopeOf(JUNO, lang))).toEqual([
        ...STATES[lang],
        NO_TIME[lang],
        POLICY[lang],
      ])
      expect(states(await scopeOf(ARI, lang))).toEqual([
        ...STATES[lang],
        TOO_LITTLE[lang],
        POLICY[lang],
      ])
    },
    60_000
  )

  it.each(['ko', 'en'] as const)(
    'a line it points to is really there, %s',
    async (lang) => {
      for (const person of [JUNO, ARI, { ...ARI, birthTimeUnknown: true }]) {
        const tables = await tablesOf(person, lang)
        const pointed = text(tables, 'scope')
          .split('\n')
          .filter((l) => [NO_TIME[lang], TOO_LITTLE[lang]].includes(l.split(':')[0]))
          .flatMap((l) => [...l.matchAll(/'([^']+)'/g)].map((m) => m[1]))
        expect(pointed.length).toBeGreaterThan(0)
        for (const name of pointed) expect(text(tables, 'head')).toContain(`${name}:`)
      }
    },
    60_000
  )

  it('one system alone names only its own spans', async () => {
    const saju = (await scopeOf(MINA, 'en', { saju: true, astro: false })).join('\n')
    expect(saju).not.toMatch(/Zi Wei|transit|eclipse/)
    const astro = (await scopeOf(MINA, 'en', { saju: false, astro: true })).join('\n')
    expect(astro).toContain('Calculated: years 1990~2080, transits 2026-06~2029-12,')
    expect(astro).not.toMatch(/saju|Zi Wei|months|days/)
    const noHouses = (await scopeOf(JUNO, 'en', { saju: false, astro: true })).join('\n')
    expect(noHouses).toContain('Calculated: transits 2026-06~2029-12,')
  }, 60_000)

  it('for two people the words are explained once, the second person has only his own', async () => {
    const { tables } = await buildCoupleRawTables(
      { a: MINA, b: JUNO } as Parameters<typeof buildCoupleRawTables>[0],
      {
        ...{ now: NOW, viewerTimeZone: 'Asia/Seoul', lang: 'ko', sources: BOTH, ziwei: true },
        ...{ relation: 'lover', evidence: 0 },
      } as Parameters<typeof buildCoupleRawTables>[1]
    )
    const [a, b] = tables
      .filter((t) => t.text.includes('자료의 범위'))
      .map((t) => t.text.split('\n'))
    expect(a).toHaveLength(8)
    expect(b).toEqual([
      '[{B}: 자료의 범위]',
      '계산 결과 있음: 세운 2016~2056, 월운 2026-06~2027-12, 일진 2026-12-30~2027-01-12, 트랜짓 2026-06~2029-12',
      "생시 불명으로 사용할 수 없음: '태어난 시간 모름' 줄에 적힌 것과 자미두수",
    ])
  }, 60_000)

  // ─── 여러 출생 ───────────────────────────────────────────────────────────────────────
  it('every span equals the first and last row of its table, 200 random births', async () => {
    let seed = 20261231
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return Math.floor((seed / 2147483648) * n)
    }
    const two = (n: number) => String(n).padStart(2, '0')
    for (let i = 0; i < 200; i++) {
      const person = {
        ...MINA,
        birthDate: `${1935 + random(80)}-${two(1 + random(12))}-${two(1 + random(28))}`,
        birthTime: `${two(random(24))}:${two(random(60))}`,
        birthTimeUnknown: random(5) === 0,
        birthCityUnknown: random(6) === 0,
        sex: ([null, 'female', 'male', 'male', 'female'] as const)[random(5)],
      } as Person
      const sources = [BOTH, BOTH, { saju: true, astro: false }, { saju: false, astro: true }][
        random(4)
      ]
      const now = new Date(Date.UTC(2026, random(24), 1 + random(28), random(24)))
      const tables = await tablesOf(person, 'en', sources, now)
      const said = text(tables, 'scope').split('\n')[1]
      const span = (name: RegExp) => said.match(name)?.slice(1)
      const ends = (name: string, size: number, at = 0) => {
        const own = rows(tables, name)
        return own.length
          ? [
              own[0].slice(0, size),
              own
                .at(-1)!
                .split(' | ')[0]
                .slice(at, at + size),
            ]
          : undefined
      }
      const label = `${JSON.stringify({ ...person, ...sources })} ${now.toISOString()}\n${said}`
      expect(span(/years (\d{4})~(\d{4})/), label).toEqual(
        ends('years', 4) ?? ends('calendar years', 4)
      )
      expect(span(/, Zi Wei years (\d{4})~(\d{4})/), label).toEqual(ends('ziwei years', 4))
      expect(span(/days (\S+)~([\d-]+)/), label).toEqual(ends('days', 10))
      const transits = text(tables, 'transits').match(/(\d{4}-\d\d)-\d\d~(\d{4}-\d\d)-\d\d\]/)
      expect(span(/transits (\S+)~([\d-]+)/), label).toEqual(transits?.slice(1))
      // 월운은 절기로 나뉜다 — 말한 두 끝의 달이 표의 기간 안에 있고, 표가 그보다 석 주 넘게 나가지 않는다.
      const months = span(/months (\S+)~([\d-]+)/)
      for (const name of ['months', 'ziwei months']) {
        const own = rows(tables, name).map((r) => r.split(' | ')[0].split('~'))
        if (!own.length) continue
        const [from, through] = [own[0][0], own.at(-1)![1]]
        expect(from.slice(0, 7) <= months![0], label).toBe(true)
        expect(through.slice(0, 7) >= months![1], label).toBe(true)
        expect(Date.parse(`${months![0]}-28`) - Date.parse(from), label).toBeLessThan(60 * 864e5)
      }
    }
  }, 300_000)
})
