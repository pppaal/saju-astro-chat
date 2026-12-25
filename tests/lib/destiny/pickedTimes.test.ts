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
type Birth = Omit<typeof BIRTH, 'gender'> & { gender: 'male' | 'female' }
const mapOf = (over: Partial<Birth> = {}, now = NOW) =>
  buildLifeMap({ ...BIRTH, ...over, timeZone: TZ }, { now, sources: { saju: true, astro: false } })
/** 쇠(재성)가 돕지도 짐이 되지도 않는 사람. */
const NEUTRAL_METAL = { birthTime: '09:40', latitude: 36.3504, longitude: 127.3845 }
/** 돈의 가장 좋은 두 때가 모두 연말에 몰린 사람. */
const MONEY_PERSON = {
  birthDate: '1992-10-30',
  birthTime: '14:05',
  gender: 'male' as const,
  latitude: 35.1595,
  longitude: 126.8526,
}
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
    expect(en.match(/ten years to take with care \(tied\)/g)).toHaveLength(p.hardest.length)
    expect(formatPickedTimes(twin, TODAY, TZ, 'ko')).toContain('조심해서 갈 10년(동점)')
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
    expect(years.join('\n')).not.toMatch(/a good year|the best year|a year to take with care/)
  })

  it('an element that neither helps nor burdens is not read as bad luck', async () => {
    // 이 사람에게 쇠(재성)는 한신이다. 戊申 · 己酉 칸의 점수가 조금 모자라도 '돈 걱정'이 아니다.
    const map = await mapOf(NEUTRAL_METAL)
    const skill = pickTimes(map, TODAY, TZ).cycles.find((c) => c.branch === '申')!
    expect(skill.c.gods[1]).toMatchObject({ group: 'wealth', point: 0 })
    expect(skill.c.all).toBeLessThan(0)
    const rows = pickedParts(formatPickedTimes(map, TODAY, TZ, 'en')).get('Ten years at a time')!
    for (const pillar of ['戊申', '己酉']) {
      const row = rows.find((r) => r.includes(`[${pillar}`))!
      expect(row).toContain('leaning neither way: ')
      expect(row).toContain('a good time to put money aside')
      expect(row).not.toContain('money worries')
    }
    // 만 70세부터는 자리와 성과가 아니라 그 나이의 하루로.
    for (const row of rows.filter((r) => Number(/from age (\d+)/.exec(r)![1]) >= 70))
      expect(row).not.toMatch(/responsibility and standing|work \(tasks|at work/)
    // 어린 시절은 있었던 일로 적지 않는다.
    expect(rows[0]).toMatch(/childhood: (?:you )?may have |childhood: learning may /)
  })

  it('money: the good time that comes sooner is named, and the year as a whole', async () => {
    const map = await mapOf(MONEY_PERSON)
    const p = pickTimes(map, TODAY, TZ).money!
    const money = pickedParts(formatPickedTimes(map, TODAY, TZ, 'en')).get('Work and money')!
    expect(money[0]).toMatch(/^- 2027 as a whole \(2027-02-04~2028-02-03\), /)
    // 고른 두 때가 모두 연말이면 '돈은 11월부터'로 읽힌다 — 3월도 좋은 때다.
    expect(p.good.picks.map((m) => m.from)).toEqual(['2027-11-08', '2027-12-07'])
    expect(p.sooner).toMatchObject({ from: '2027-03-06', c: { money: 3 } })
    expect(money[1]).toContain('- a good time that comes sooner 2027-03-06~2027-04-04: ')
    // 가까운 때부터.
    const starts = money.slice(1, -1).map((r) => /\d{4}-\d{2}-\d{2}/.exec(r)![0])
    expect(starts).toEqual([...starts].sort())
  })

  it('love: what the void means is said once, a far year is no reason to wait', async () => {
    const map = await mapOf(NEUTRAL_METAL)
    const text = formatPickedTimes(map, TODAY, TZ, 'en')
    expect(text.match(/take big promises slowly/g)).toHaveLength(1)
    expect(text).toMatch(
      /- best time 2027-03-06~2027-04-04: .*\. For preparing and finishing, not for starting: meet and get to know each other, take big promises slowly \[癸卯/
    )
    const far = formatPickedTimes(await mapOf(MONEY_PERSON), TODAY, TZ, 'en')
    expect(far).toMatch(
      /- the clearest year 2031 \(turns 39\): two signs of love fall in one year; it is far off, and that does not mean waiting for it\. /
    )
    // 상대의 성별은 자료에 없다.
    expect(text).toContain('Whether the other person is a man or a woman is not known')
    expect(formatPickedTimes(map, TODAY, TZ, 'ko')).toContain('상대가 남자인지 여자인지는 모름')
  })

  it('the hardest of all is named even when it is over, with the hardest still ahead', async () => {
    const map = await mapOf({}, new Date('2045-05-01T12:00:00Z'))
    const text = formatPickedTimes(map, '2045-05-01', TZ, 'en')
    expect(text).toMatch(/from age 32 .*past, ten years to take with care/)
    expect(text).toMatch(
      /of those still ahead, (?:the one to take with care|a little more care needed than in the others)/
    )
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
    expect(unsexed).not.toContain('someone you could build something with')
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
      '- next good day 2027-01-12 (Tue): ask for help',
      '- next good day 2027-01-28 (Thu): plan a trip',
      '- also a day to take with care 2027-01-02 (Sat): rest early',
      '- day to take with care 2027-01-23 (Sat): the line of every good day',
    ])
    const ko = formatPickedDays({ ym: '2027-01', days: DAYS }, '2026-12-26', 'ko')
    expect(ko).toMatch(/^## 계산이 고른 때: 2027-01의 날 \(이 사이트의 달력 페이지/)
    expect(ko).toContain('- 가장 좋은 날 2027-01-09 (토)')
    expect(ko).toContain('- 조심할 날 2027-01-23 (토)')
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
      // 으뜸과 같은 점수면 둘 다 '가장 좋은 날'이고, 줄은 날짜 순서다.
      '- best day 2027-01-04 (Mon, tied with 2027-01-09)',
      '- best day 2027-01-09 (Sat, tied with 2027-01-04)',
      '- next good day 2027-01-12 (Tue, tied with 2027-01-20)',
      '- day to take with care 2027-01-23 (Sat, 3 more days score the same)',
      '- day to take with care 2027-01-26 (Tue, 3 more days score the same)',
    ])
    expect(rows('ko')[1]).toBe('- 가장 좋은 날 2027-01-09 (토, 2027-01-04도 같은 점수)')
    expect(rows('ko')[3]).toBe('- 조심할 날 2027-01-23 (토, 같은 점수가 3일 더 있음)')
  })

  it('a good day gets its own reason and something to do, not advice for a quarrel', () => {
    const cool = { t: 'Stepping away for a moment when things heat up', g: null, band: false }
    const work = { t: "Building on what's already working", g: 'work', band: true }
    const rest = 'Drive comes easily, and friendly competition tends to help.'
    const marked = (iso: string, k: string, score: number, line = rest): MarkedDay => ({
      iso,
      k,
      score,
      lineParts: { rest: line },
      good: [cool, work],
    })
    const days = [
      marked('2027-01-22', 'best', 90),
      marked('2027-01-25', 'good', 70, 'Ideas and projects tend to flow.'),
      marked('2027-01-27', 'easy', 8, 'Feelings with people close to you can rub.'),
    ]
    const text = formatPickedDays({ ym: '2027-01', days }, TODAY, 'en')
    expect(text.split('\n').slice(1)).toEqual([
      "- best day 2027-01-22 (Fri): Drive comes easily, and friendly competition tends to help. One use: Building on what's already working",
      '- next good day 2027-01-25 (Mon): Ideas and projects tend to go well. One use: Stepping away for a moment when things heat up',
      '- day to take with care 2027-01-27 (Wed): Feelings with people close to you can rub. One use: Stepping away for a moment when things heat up',
    ])
    expect(poeticHit(text, 'en')).toBeNull()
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
