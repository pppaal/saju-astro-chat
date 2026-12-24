/**
 * '계산이 고른 때'(pickedTimes)의 규칙 — 동점, 공망, 문턱, 빼는 것(만 18세 미만 · 한 체계만 · 성별 모름 · 시간
 * 모름), 결정성, 한 달의 날. 고른 줄이 표와 같은지는 pickedTimes.table.test.ts 가 200명으로 본다.
 */
import { describe, expect, it } from 'vitest'
import { buildDestinyContext } from '@/lib/destiny/counselorContext'
import { buildLifeMap, type LifeMap } from '@/lib/destiny/lifeMap'
import {
  formatPickedDays,
  formatPickedTimes,
  pickDays,
  pickTimes,
  withoutSexFacts,
  type MarkedDay,
} from '@/lib/destiny/pickedTimes'
import { cutPicked, pickedParts } from '../../helpers/pickedBlock'
import { poeticHit } from '../../helpers/poeticWords'

const TZ = 'Asia/Seoul'
const NOW = new Date('2026-12-26T12:00:00Z')
const TODAY = '2026-12-26'
const LANGS = ['ko', 'en'] as const
const BIRTH = {
  birthDate: '1987-02-26',
  birthTime: '20:10',
  gender: 'female' as const,
  latitude: 37.5665,
  longitude: 126.978,
}
const mapOf = (over: Partial<typeof BIRTH & { gender: 'male' | 'female' }> = {}, now = NOW) =>
  buildLifeMap({ ...BIRTH, ...over, timeZone: TZ }, { now, sources: { saju: true, astro: false } })
const partNames = (text: string) => [...pickedParts(text).keys()]

describe('the same person on the same day', () => {
  it('gets the same text; another now moves the window', async () => {
    const once = async (now: Date) =>
      cutPicked(
        (
          await buildDestinyContext({ ...BIRTH, timezone: TZ }, now, 'en', undefined, {
            saju: true,
            astro: false,
          })
        ).daily,
        'en'
      ).block
    const first = await once(NOW)
    expect(first).toContain('looked at: 2027~2036')
    expect(await once(new Date('2026-12-26T03:00:00Z'))).toBe(first)
    const later = await once(new Date('2028-06-10T12:00:00Z'))
    expect(later).toContain('looked at: 2029~2038')
    expect(later).toContain('2029 (2029-02-03~2030-02-03, turns 42), the coming year')
    expect(later).not.toContain('2027-')
  })

  it('between New Year and Ipchun the year about to start is named as this year', async () => {
    const now = new Date('2027-01-10T12:00:00Z')
    const map = await mapOf({}, now)
    expect(formatPickedTimes(map, '2027-01-10', TZ, 'ko')).toContain('곧 시작하는 올해')
    expect(formatPickedTimes(map, '2027-01-10', TZ, 'en')).toContain('this year, about to start')
  })
})

describe('ties, void times and thresholds', () => {
  it('two hardest or best times with the same score are named as ties', async () => {
    const map = await mapOf()
    const { period } = map
    // 셈이 같은 두 칸 — 같은 간지면 점수가 같다.
    const twin: LifeMap = {
      ...map,
      cycles: map.cycles.map((c, i) => (i === 7 ? c : { ...c, stem: '丙', branch: '午' })),
    }
    expect(period).toBeTruthy()
    const p = pickTimes(twin, TODAY, TZ)
    expect(p.hardest.length).toBeGreaterThan(1)
    expect(new Set(p.hardest.map((c) => c.c.all)).size).toBe(1)
    const en = formatPickedTimes(twin, TODAY, TZ, 'en')
    expect(en.match(/the hardest ten years \(tied\)/g)).toHaveLength(p.hardest.length)
    expect(formatPickedTimes(twin, TODAY, TZ, 'ko')).toContain('가장 힘든 10년(동점)')
  })

  it('love months: a better month next to the best one is never passed over in silence', async () => {
    const love = async (birth: object, timeZone: string) => {
      const map = await buildLifeMap({ ...birth, timeZone } as Parameters<typeof buildLifeMap>[0], {
        now: NOW,
        sources: { saju: true, astro: false },
      })
      return pickedParts(formatPickedTimes(map, TODAY, timeZone, 'en')).get('Love')!
    }
    // 두 달이 나란히 가장 높다 — 하나만 적고 더 낮은 달을 '둘째'라고 하지 않는다.
    const twins = await love(
      {
        birthDate: '1968-04-14',
        birthTime: '11:34',
        gender: 'female',
        latitude: -36.8485,
        longitude: 174.7633,
      },
      'Pacific/Auckland'
    )
    expect(twins[0]).toMatch(/^- best time 2027-10-09~2027-11-07 \(tied\): /)
    expect(twins[1]).toMatch(/^- best time 2027-11-08~\S+ \(tied\): /)
    // 둘째로 높은 달이 바로 옆 달이다.
    const beside = await love(
      {
        birthDate: '1947-04-01',
        birthTime: '11:55',
        gender: 'male',
        latitude: 41.8781,
        longitude: -87.6298,
      },
      'America/Chicago'
    )
    expect(beside[0]).toMatch(/^- best time 2027-03-05~/)
    expect(beside[1]).toMatch(/^- second best time 2027-02-03~/)
  })

  it('a void time is counted, and always says what it is for', async () => {
    const map = await mapOf()
    const p = pickTimes(map, TODAY, TZ)
    const voidYear = p.hardYears.picks[0]
    expect(voidYear).toMatchObject({ year: 2035, c: { isVoid: true } })
    const row = (l: 'ko' | 'en') =>
      formatPickedTimes(map, TODAY, TZ, l)
        .split('\n')
        .find((r) => r.startsWith('- 2035'))
    expect(row('en')).toMatch(/For preparing and finishing, not for starting \[乙卯 .*, void\]$/)
    expect(row('ko')).toMatch(/시작보다 준비와 마무리 \[乙卯 .*, 공망\]$/)
  })

  it('a time under the threshold is only compared, never called good or hard', async () => {
    // 가운데 점수뿐인 열 해 — 좋은 해 하나, 힘든 해 하나를 '그중'으로만.
    const map = await mapOf()
    const flat: LifeMap = {
      ...map,
      years: map.years.map((y) => (y.stem ? { ...y, stem: '戊', branch: '申' } : y)),
    }
    const p = pickTimes(flat, TODAY, TZ)
    expect(p.goodYears.clear).toBe(false)
    expect(p.hardYears.clear).toBe(false)
    const years = pickedParts(formatPickedTimes(flat, TODAY, TZ, 'en')).get('Year by year')!
    expect(years.join('\n')).not.toMatch(/a good year|the best year|a hard year|the hardest year/)
  })

  it('the hardest of all is named even when it is over, with the hardest still ahead', async () => {
    const map = await mapOf({}, new Date('2045-05-01T12:00:00Z'))
    const text = formatPickedTimes(map, '2045-05-01', TZ, 'en')
    expect(text).toMatch(/from age 32 .*past, the hardest ten years/)
    expect(text).toMatch(/hardest of those still ahead|least easy of those still ahead/)
  })
})

describe('what is left out', () => {
  it('under 18: no love and no money rows; the rest speaks of school, not work', async () => {
    const map = await mapOf({ birthDate: '2011-05-02' })
    const p = pickTimes(map, TODAY, TZ)
    expect(p.love).toBeNull()
    expect(p.money).toBeNull()
    for (const l of LANGS) {
      const text = formatPickedTimes(map, TODAY, TZ, l)
      expect(partNames(text)).toHaveLength(2)
      expect(text).not.toMatch(/사랑|결혼|연인|\blove\b|marriage|dating|salary|월급/i)
    }
    // 만 18세가 되는 날부터 싣는다.
    expect(pickTimes(map, '2029-05-01', TZ).love).toBeNull()
    expect(pickTimes(map, '2029-05-02', TZ).love).not.toBeNull()
  })

  it('no element roles: no ten years, years or money, and love stays', async () => {
    const map = await mapOf()
    const bare = { ...map, period: { ...map.period!, roles: null } }
    const text = formatPickedTimes(bare, TODAY, TZ, 'en')
    expect(partNames(text)).toEqual(['Year by year', 'Love'])
    // 해에서 남는 것은 견주어 볼 지난 해 하나뿐이다 — 오행의 역할을 쓰지 않는다.
    expect(pickedParts(text).get('Year by year')).toEqual([
      expect.stringContaining('a past year to compare'),
    ])
  })

  it('sex not given: no ten-year rows and no partner star', async () => {
    const map = await mapOf()
    const plain = formatPickedTimes(map, TODAY, TZ, 'en')
    const unsexed = formatPickedTimes(withoutSexFacts(map), TODAY, TZ, 'en')
    expect(plain).toContain('partner star')
    expect(unsexed).not.toContain('partner star')
    expect(unsexed).not.toContain('someone who could be a real partner')
    // 대운은 성별로 도는 방향이 갈린다 — 짐작한 방향의 10년 칸을 고른 때라고 적지 않는다.
    expect(partNames(plain)[0]).toBe('Ten years at a time')
    expect(partNames(unsexed)).toEqual(partNames(plain).slice(1))
    const daily = async (genderUnknown: boolean) =>
      (
        await buildDestinyContext({ ...BIRTH, timezone: TZ, genderUnknown }, NOW, 'en', undefined, {
          saju: true,
          astro: false,
        })
      ).daily
    const [a, b] = [cutPicked(await daily(false), 'en'), cutPicked(await daily(true), 'en')]
    expect(a.block).toBe(plain)
    expect(b.block).toBe(unsexed)
    // 표는 그대로다.
    expect(b.rest).toBe(a.rest)
  })

  it('astrology only: love years by house, nothing from saju; without houses no block', async () => {
    const map = await mapOf()
    const astro: LifeMap = {
      ...map,
      sources: { saju: false, astro: true },
      houses: 'ok',
      period: undefined,
      cycles: [],
      years: map.years.map((y) => ({
        year: y.year,
        age: y.age,
        from: y.from,
        through: y.through,
        jupiter: y.year % 12 === 0 ? [7] : [1],
        saturn: [2],
      })) as LifeMap['years'],
    }
    for (const l of LANGS) {
      const text = formatPickedTimes(astro, TODAY, TZ, l)
      expect(partNames(text)).toHaveLength(1)
      expect(text).toContain('2028')
      expect(text.split('\n').slice(1).join('\n')).not.toMatch(
        /[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]|사주|saju|열두 달|twelve months/i
      )
    }
    const noHouses = {
      ...astro,
      houses: 'time-unknown' as const,
      years: astro.years.map((y) => ({ ...y, jupiter: undefined, saturn: undefined })),
    }
    for (const l of LANGS) expect(formatPickedTimes(noHouses, TODAY, TZ, l)).toBe('')
  })

  it('birth time unknown: the block is built from the three pillars', async () => {
    const map = await buildLifeMap(
      { ...BIRTH, birthTime: '12:00', birthTimeUnknown: true, timeZone: TZ },
      { now: NOW, sources: { saju: true, astro: false } }
    )
    expect(map.period!.includeHour).toBe(false)
    expect(partNames(formatPickedTimes(map, TODAY, TZ, 'en'))).toHaveLength(4)
  })
})

const day = (iso: string, k: string, score: number, uses: string[] = ['call a friend']) => ({
  iso,
  k,
  score,
  good: [...uses.map((t) => ({ t, band: false })), { t: 'the line of every good day', band: true }],
})
const DAYS: MarkedDay[] = [
  day('2027-01-02', 'easy', 12, ['rest early']),
  day('2027-01-05', 'good', 71, ['sign papers']),
  day('2027-01-09', 'best', 80, ['meet people']),
  day('2027-01-12', 'good', 75, ['meet people', 'ask for help']),
  day('2027-01-15', 'mixed', 90),
  day('2027-01-20', 'good', 66),
  day('2027-01-23', 'easy', 9, []),
  day('2027-01-26', 'easy', 20, ['rest early']),
  day('2027-01-28', 'best', 78, ['meet people', 'plan a trip']),
]

describe('days of a month', () => {
  it('three best and two hardest by the marks of the calendar page, one use each', () => {
    const text = formatPickedDays({ ym: '2027-01', days: DAYS }, '2026-12-26', 'en')
    expect(text.split('\n')).toEqual([
      expect.stringMatching(/^## PICKED BY THE CALCULATION: days of 2027-01 \(.*calendar page/),
      '- best day 2027-01-09 (Sat): meet people',
      '- next good day 2027-01-28 (Thu): plan a trip',
      '- next good day 2027-01-12 (Tue): ask for help',
      '- hardest day 2027-01-23 (Sat): the line of every good day',
      '- next hard day 2027-01-02 (Sat): rest early',
    ])
    const ko = formatPickedDays({ ym: '2027-01', days: DAYS }, '2026-12-26', 'ko')
    expect(ko).toMatch(/^## 계산이 고른 때: 2027-01의 날 \(이 사이트의 달력 페이지/)
    expect(ko).toContain('- 가장 좋은 날 2027-01-09 (토)')
    expect(ko).toContain('- 가장 힘든 날 2027-01-23 (토)')
    expect(poeticHit(ko, 'ko')).toBeNull()
    expect(poeticHit(text, 'en')).toBeNull()
  })

  it('days with the same score are named as a tie, also when only one of them has a row', () => {
    const days = [
      day('2027-01-04', 'good', 80, ['ask for help']),
      day('2027-01-09', 'best', 80, ['meet people']),
      day('2027-01-12', 'good', 66, ['plan a trip']),
      day('2027-01-20', 'good', 66),
      day('2027-01-21', 'mixed', 80),
      ...['23', '26', '27', '30'].map((d) => day(`2027-01-${d}`, 'easy', 9, ['rest early'])),
    ]
    const rows = (l: 'en' | 'ko') =>
      formatPickedDays({ ym: '2027-01', days }, TODAY, l)
        .split('\n')
        .slice(1)
        .map((r) => r.split(':')[0])
    expect(rows('en')).toEqual([
      '- best day 2027-01-09 (Sat, tied with 2027-01-04)',
      '- next good day 2027-01-04 (Mon, tied with 2027-01-09)',
      '- next good day 2027-01-12 (Tue, tied with 2027-01-20)',
      '- hardest day 2027-01-23 (Sat, 3 more days score the same)',
      '- next hard day 2027-01-26 (Tue, 3 more days score the same)',
    ])
    expect(rows('ko')[0]).toBe('- 가장 좋은 날 2027-01-09 (토, 2027-01-04도 같은 점수)')
    expect(rows('ko')[3]).toBe('- 가장 힘든 날 2027-01-23 (토, 같은 점수가 3일 더 있음)')
  })

  it('days that are over are not offered; a month without marks gives nothing', () => {
    const { best, hard } = pickDays(DAYS, '2027-01-21')
    expect(best.map((d) => d.iso)).toEqual(['2027-01-28'])
    expect(hard.map((d) => d.iso)).toEqual(['2027-01-23', '2027-01-26'])
    const plain = [day('2027-01-03', 'ordinary', 50), day('2027-01-04', 'mixed', 60)]
    for (const l of LANGS) {
      expect(formatPickedDays({ ym: '2027-01', days: plain }, TODAY, l)).toBe('')
      expect(formatPickedDays({ ym: '2027-01', days: DAYS }, '2027-02-01', l)).toBe('')
    }
  })
})
