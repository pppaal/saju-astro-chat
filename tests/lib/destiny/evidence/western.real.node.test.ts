/**
 * The link table of the Western birth chart (src/lib/destiny/evidence/western.ts) on made-up people: three
 * charts written out by hand from a separate calculation (longitudes and houses straight from the ephemeris,
 * own arithmetic), then a few hundred random births where every word of the table must follow from the chart.
 *
 * @vitest-environment node
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { describeCase } = await import('../../../accuracy/lib/sheetPeople')
const { edgeCases, manyCases } = await import('../../../accuracy/lib/edgePeople')
const { westernBirthRelations } = await import('@/lib/destiny/evidence/western')
const { loadRawBase, loadRawPerson } = await import('@/lib/destiny/rawTables/load')
const { writeRawPerson } = await import('@/lib/destiny/rawTables/person')
const { personNeeds } = await import('@/lib/destiny/rawTables/manifest')
const { gapsIn } = await import('@/lib/destiny/rawTables/check')
const { bodyName } = await import('@/lib/destiny/rawTables/words')
const { SIGN_RULERS_BY_SIGN } = await import('@/lib/astrology/foundation/dignities')
type SheetPerson = import('@/lib/destiny/sheetRows').SheetPerson
type RawPerson = import('@/lib/destiny/rawTables/load').RawPerson
type RawPersonOptions = import('@/lib/destiny/rawTables/load').RawPersonOptions
type SheetLang = import('@/lib/destiny/sheetWords').SheetLang

const NOW = new Date('2026-12-30T03:00:00Z')
const ASTRO = { saju: false, astro: true }
const LANGS = ['ko', 'en'] as const
const PLACE = {
  daegu: { timeZone: 'Asia/Seoul', latitude: 35.8714, longitude: 128.6014 },
  gwangju: { timeZone: 'Asia/Seoul', latitude: 35.16, longitude: 126.85 },
  chicago: { timeZone: 'America/Chicago', latitude: 41.8781, longitude: -87.6298 },
  busan: { timeZone: 'Asia/Seoul', latitude: 35.1796, longitude: 129.0756 },
}
const born = (
  birthDate: string,
  birthTime: string,
  place: keyof typeof PLACE,
  more: Partial<SheetPerson> = {}
): SheetPerson => ({
  birthDate,
  birthTime,
  birthTimeUnknown: false,
  birthCityUnknown: false,
  sex: 'female',
  ...PLACE[place],
  ...more,
})
const tableOf = (raw: Pick<RawPerson, 'view'>, lang: SheetLang) =>
  westernBirthRelations(raw as RawPerson, lang).flatMap(([, rows]) => rows())
const linksOf = async (
  person: SheetPerson,
  lang: SheetLang,
  opts: Partial<RawPersonOptions> = {}
) => tableOf(await loadRawBase(person, { now: NOW, sources: ASTRO, ...opts }), lang)

const DAEGU = born('1991-04-23', '06:15', 'daegu')
const GWANGJU = born('1993-06-27', '19:20', 'gwangju', { sex: 'male' })
const CHICAGO = born('1985-02-14', '03:20', 'chicago')

describeRealEphemeris('chart links, written out by hand', () => {
  it('names each house ruler, where it stands and what it meets (Korean)', async () => {
    expect(await linksOf(DAEGU, 'ko')).toEqual([
      '[점성 관계, 출생 차트에서 계산] 맡은 하우스 | 지배성(하우스가 시작하는 별자리의 전통 주인): 별자리, 하우스 | 5도 안의 각도와 오브, 접근 = 태어난 때 오브가 줄던 각, 분리 = 늘던 각(행성끼리만)',
      '1하우스 | 금성: 쌍둥이자리, 2하우스 | -',
      '2, 6하우스 | 수성: 양자리, 12하우스 | 달 삼각 0.5 분리, 해왕성 사각 2.5 접근, 북교점 사각 3.5',
      '3, 4하우스 | 달: 사자자리, 4하우스 | 명왕성 사각 0.2 분리, 수성 삼각 0.5 분리',
      '5하우스 | 태양: 황소자리, 12하우스 | 목성 사각 2.1 접근, 토성 사각 4.1 접근',
      '7하우스 | 화성: 게자리, 3하우스 | 상승점 육분 0.9, 천왕성 대립 3.0 접근',
      '8, 12하우스 | 목성: 사자자리, 4하우스 | 토성 대립 2.0 접근, 태양 사각 2.1 접근',
      '9, 10, 11하우스 | 토성: 물병자리, 10하우스 | 목성 대립 2.0 접근, 태양 사각 4.1 접근',
      '태양과 달의 넓은 각(오브 5~8도): 태양-중천점 사각 6.4',
      '뮤추얼 리셉션(서로 상대가 다스리는 별자리에 있음): 없음',
      '하우스 기준: 출생 차트와 이 표는 플라시두스, 프로펙션은 홀사인(상승점의 별자리 전체가 1하우스). 둘의 별자리가 다른 하우스: 4, 5, 6, 10, 11, 12',
    ])
  })

  it('says the same in English, with a planet that rules no house last', async () => {
    expect(await linksOf(GWANGJU, 'en')).toEqual([
      '[CHART LINKS, calculated from the birth chart] houses ruled | ruler (traditional ruler of the sign on the cusp): sign, house | aspects within 5 degrees with orb; applying = orb closing at birth, separating = opening (between planets only)',
      'houses 1, 3, 12 | Jupiter: Libra, house 9 | Sun square 0.0 separating',
      'house 2 | Saturn: Pisces, house 2 | Ascendant sextile 0.4, Mars opposition 2.3 separating',
      'houses 4, 11 | Mars: Virgo, house 8 | Saturn opposition 2.3 separating, Ascendant trine 2.7, Sun sextile 3.4 separating',
      'houses 5, 10 | Venus: Taurus, house 5 | Uranus trine 0.1 separating, Neptune trine 0.7 separating, Pluto opposition 2.2 applying',
      'houses 6, 7, 9 | Mercury: Cancer, house 7 | Pluto trine 4.5 separating',
      'house 8 | Sun: Cancer, house 7 | Jupiter square 0.0 separating, Mars sextile 3.4 separating',
      'rules no house | Moon: Libra, house 9 | North Node sextile 0.2',
      'Wide aspects of the Sun and Moon (orb 5-8 degrees): Sun-Saturn trine 5.7 separating, Sun-Ascendant opposition 6.1, Sun-Moon square 6.4 separating, Moon-Jupiter conjunction 6.4 separating, Moon-Midheaven conjunction 6.7, Moon-Neptune square 8.0 applying',
      'Mutual reception (each in a sign the other rules): none',
      'Houses: Placidus in the birth chart and here; whole sign in the profection table (house 1 = the whole rising sign). Houses whose sign differs between the two: 2, 3, 4, 5, 6, 8, 9, 10, 11, 12',
    ])
    const chicago = await linksOf(CHICAGO, 'en')
    expect(chicago).toContain(
      'house 8 | Sun: Aquarius, house 2 | Ascendant sextile 1.2, Saturn square 2.1 applying, North Node square 2.9, Mercury conjunction 3.9 applying, Moon sextile 4.0 applying'
    )
    expect(chicago).toContain(
      'houses 6, 7, 9 | Mercury: Aquarius, house 2 | Moon sextile 0.2 applying, North Node square 1.0, Ascendant sextile 2.7, Midheaven trine 3.7, Sun conjunction 3.9 applying, Uranus sextile 4.4 separating'
    )
  })

  it('names two planets that each stand in a sign the other rules', async () => {
    const busan = await linksOf(born('1988-10-09', '17:40', 'busan', { sex: 'male' }), 'ko')
    expect(busan).toContain('뮤추얼 리셉션(서로 상대가 다스리는 별자리에 있음): 수성-금성')
    expect(busan.at(-1)).toMatch(/다른 하우스: 6, 12$/)
  })

  it('without the time of birth: no houses, no Moon, and why', async () => {
    const noTime = { ...DAEGU, birthTime: '12:00', birthTimeUnknown: true }
    expect(await linksOf(noTime, 'ko')).toEqual([
      '[점성 관계, 출생 차트에서 계산] 태어난 시간을 몰라 하우스 지배성과 달의 각은 없음. 출생 차트에 있는 행성끼리의 각도: 접근 = 태어난 때 오브가 줄던 각, 분리 = 늘던 각',
      '접근: 태양-목성, 목성-토성, 수성-해왕성, 화성-천왕성, 태양-토성',
      '분리: 없음',
      '태양의 넓은 각(오브 5~8도): 없음',
      '뮤추얼 리셉션(서로 상대가 다스리는 별자리에 있음): 없음',
    ])
    const en = (await linksOf(noTime, 'en')).join('\n')
    expect(en).toMatch(/birth time unknown, so no house rulers and no aspects of the Moon/)
    expect(en).not.toMatch(/house \d|Moon-|-Moon|Ascendant|Midheaven/)
  })

  it('without the place of birth: the Moon stays, and what the hour decides is set apart', async () => {
    const rows = await linksOf({ ...GWANGJU, birthCityUnknown: true }, 'en')
    expect(rows[0]).toMatch(/birth place unknown, so no house rulers\./)
    expect(rows.join('\n')).not.toMatch(/house \d|Ascendant|Midheaven/)
    // The Sun is 0.01 degrees from the exact square: a few hours decide.
    expect(rows).toContain('May depend on the time of birth: Sun-Jupiter, Venus-Uranus')
    expect(rows.find((r) => r.startsWith('Separating: '))).toMatch(/Mars-Saturn/)
    expect(rows.find((r) => r.startsWith('Wide '))).toMatch(/Moon-Neptune square 8\.0 applying/)
  })

  it('beyond the polar circle both count whole signs', async () => {
    const north = edgeCases().find((c) => (c.person.latitude ?? 0) > 69)!
    const rows = await linksOf(north.person, 'ko')
    expect(rows.at(-1)).toMatch(/이 표는 홀사인, .*다른 하우스: 없음$/)
  })
})

const HOUR = 1 / 24
const SIGNS = [
  ...['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo'],
  ...['Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'],
]
const ASPECT: Record<string, number> = {
  conjunction: 0,
  sextile: 60,
  square: 90,
  trine: 120,
  opposition: 180,
}
const { default: swe } = (await import('swisseph')) as unknown as {
  default: Record<string, number> & {
    swe_calc_ut: (jd: number, id: number, flag: number) => { longitude: number }
    swe_julday: (y: number, m: number, d: number, h: number, g: number) => number
  }
}
const IDS: Record<string, number> = Object.fromEntries(
  [
    'Sun',
    'Moon',
    'Mercury',
    'Venus',
    'Mars',
    'Jupiter',
    'Saturn',
    'Uranus',
    'Neptune',
    'Pluto',
  ].map((name, i) => [name, i])
)
const orbAt = (jd: number, a: string, b: string, type: string) => {
  const [x, y] = [a, b].map((name) => swe.swe_calc_ut(jd, IDS[name], 2).longitude)
  const gap = Math.abs(((x - y + 540) % 360) - 180)
  return Math.abs(gap - ASPECT[type])
}

describeRealEphemeris('chart links of many made-up people', () => {
  const made: Array<{ about: string; raw: Pick<RawPerson, 'view'>; rows: string[] }> = []
  beforeAll(async () => {
    for (const c of manyCases(340, 20277)) {
      const raw = await loadRawBase(c.person, { ...c, sources: ASTRO })
      made.push({ about: describeCase(c), raw, rows: tableOf(raw, 'en') })
    }
  }, 600_000)
  const housed = () => made.filter(({ raw }) => !raw.view.sky!.natal.placeUnreliable)
  const rulers = (rows: readonly string[]) =>
    rows.filter((r) => r.split(' | ').length === 3).slice(1)

  it('every house has one ruler, and it is the ruler of the sign on its cusp', () => {
    expect(housed().length).toBeGreaterThan(200)
    for (const { about, raw, rows } of housed()) {
      const { houses, planets } = raw.view.sky!._chart
      const seen = rulers(rows).flatMap((row) => {
        const [ruled, place] = row.split(' | ')
        const [name, sign, house] = /^(.+): (.+), house (\d+)$/.exec(place)!.slice(1)
        const at = planets.find((p) => bodyName(p.name, 'en') === name)!
        expect([sign, Number(house)], `${about} ${name}`).toEqual([at.sign, at.house])
        return (ruled.match(/\d+/g) ?? []).map((n) => [Number(n), name] as const)
      })
      expect(
        seen.sort((a, b) => a[0] - b[0]),
        about
      ).toEqual(houses.map((h) => [h.index, SIGN_RULERS_BY_SIGN[h.sign]]))
    }
  })

  it('gives the aspects of the birth chart table and no others, with the same orb', () => {
    for (const { about, raw, rows } of housed()) {
      const { strong, mid } = raw.view.sky!.aspects
      const own = [...strong, ...mid].map(
        (x) =>
          `${[x.from, x.to].map((b) => bodyName(b, 'en')).sort()} ${x.type} ${x.orb.toFixed(1)}`
      )
      const told = rulers(rows).flatMap((row) => {
        const [, place, cell] = row.split(' | ')
        const name = place.split(':')[0]
        return cell === '-'
          ? []
          : cell.split(', ').map((x) => {
              const [other, type, orb] = /^(.+) (\w+) (\d\.\d)(?: \w+)?$/.exec(x)!.slice(1)
              return `${[name, other].sort()} ${type} ${orb}`
            })
      })
      const seven = new RegExp('\\b(?:Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn)\\b')
      expect([...new Set(told)].sort(), about).toEqual(
        [...new Set(own.filter((x) => seven.test(x)))].sort()
      )
    }
  })

  it('applying and separating are what the sky did in the minutes around the birth', () => {
    let checked = 0
    for (const { about, raw, rows } of housed()) {
      const jd = raw.view.sky!._natalRaw.meta!.jdUT as number
      for (const row of rulers(rows)) {
        const name = row.split(' | ')[1].split(':')[0]
        for (const [, other, type, word] of row.matchAll(
          /(?:\| |, )(\w+) (\w+) \d\.\d (applying|separating)/g
        )) {
          const [before, after] = [-HOUR / 6, HOUR / 6].map((h) => orbAt(jd + h, name, other, type))
          const at = orbAt(jd, name, other, type)
          // Exact within these ten minutes: the orb is rising on both sides.
          if (before > at && after > at) continue
          checked++
          expect(after < before ? 'applying' : 'separating', `${about} ${name}-${other}`).toBe(word)
        }
      }
    }
    expect(checked).toBeGreaterThan(1500)
  })

  it('without the time a direction is given only when it holds from midnight to midnight', async () => {
    let checked = 0
    for (const c of manyCases(150, 5150)) {
      const person = { ...c.person, birthTime: '12:00', birthTimeUnknown: true }
      const raw = await loadRawBase(person, { ...c, sources: ASTRO })
      const jd = raw.view.sky!._natalRaw.meta!.jdUT as number
      const types = new Map(
        [...raw.view.sky!.aspects.strong, ...raw.view.sky!.aspects.mid].map((x) => [
          [x.from, x.to].sort().join('-'),
          x.type,
        ])
      )
      for (const row of tableOf(raw, 'en').filter((r) =>
        /^(?:Applying|Separating): \w+-/.test(r)
      )) {
        const sign = row.startsWith('Applying') ? 1 : -1
        for (const pair of row.split(': ')[1].split(', ')) {
          const [a, b] = pair.split('-')
          const type = types.get([a, b].sort().join('-'))!
          const orbs = Array.from({ length: 13 }, (_, i) =>
            orbAt(jd + (i - 6) * 2 * HOUR, a, b, type)
          )
          checked++
          for (const [i, orb] of orbs.slice(1).entries())
            expect(sign * (orbs[i] - orb), `${describeCase(c)} ${pair}`).toBeGreaterThan(-1e-6)
        }
      }
    }
    expect(checked).toBeGreaterThan(500)
  }, 600_000)

  it('the wide row holds exactly the aspects of the Sun and Moon from 5 to 8 degrees', () => {
    for (const { about, raw, rows } of housed()) {
      const { planets, ascendant, mc } = raw.view.sky!._chart
      const points = [...planets, ascendant, mc].filter((p) =>
        ['True Node', 'Ascendant', 'MC', ...Object.keys(IDS)].includes(p.name)
      )
      const expected = points.flatMap((a, i) =>
        points.slice(i + 1).flatMap((b) => {
          if (![a.name, b.name].some((n) => n === 'Sun' || n === 'Moon')) return []
          const gap = Math.abs(((a.longitude - b.longitude + 540) % 360) - 180)
          return Object.entries(ASPECT).flatMap(([type, angle]) => {
            const orb = Math.abs(gap - angle)
            return orb >= 5 && orb <= 8
              ? [`${[a, b].map((p) => bodyName(p.name, 'en')).sort()} ${type} ${orb.toFixed(1)}`]
              : []
          })
        })
      )
      const row = rows.find((r) => r.startsWith('Wide aspects'))!.split('): ')[1]
      const told =
        row === 'none'
          ? []
          : row.split(', ').map((x) => {
              const [a, b, type, orb] = /^([^-]+)-(.+) (\w+) (\d\.\d)(?: \w+)?$/.exec(x)!.slice(1)
              return `${[a, b].sort()} ${type} ${orb}`
            })
      expect(told.sort(), about).toEqual(expected.sort())
    }
  })

  it('lists the houses whose sign is not the one the profection counts', () => {
    for (const { about, raw, rows } of housed()) {
      const { houses, ascendant } = raw.view.sky!._chart
      const differ = houses
        .filter((h) => (SIGNS.indexOf(ascendant.sign) + h.index - 1) % 12 !== SIGNS.indexOf(h.sign))
        .map((h) => h.index)
      expect(rows.at(-1)!.split('the two: ')[1], about).toBe(differ.join(', ') || 'none')
    }
  })

  it('has no empty cell, no word of praise or warning, and the same table in both languages', () => {
    for (const { about, raw, rows } of made) {
      const ko = tableOf(raw, 'ko')
      expect(ko.length, about).toBe(rows.length)
      expect(ko.join('\n').match(/\d+\.\d/g), about).toEqual(rows.join('\n').match(/\d+\.\d/g))
      for (const text of [ko, rows].map((t) => t.join('\n'))) {
        expect(text, about).not.toMatch(/undefined|NaN|null|\| *(?:\||$)/m)
        expect(text, about).not.toMatch(
          /기운|흐름|에너지|좋은|나쁜|길하|흉하|energy|flow|good|bad|strong|weak|lucky/i
        )
      }
      expect(ko.join('\n').replace(/\[[^\]]*\]/, ''), about).not.toMatch(/[A-Za-z]{2}/)
    }
  })
})

describeRealEphemeris('chart links in the sheet', () => {
  const load = (person: SheetPerson, opts: Partial<RawPersonOptions> = {}) =>
    loadRawPerson(person, { now: NOW, sources: ASTRO, evidence: 1, ...opts })
  const has = async (opts: Partial<RawPersonOptions>, person = DAEGU) => {
    const raw = await load(person, opts)
    return writeRawPerson(raw, 'ko').birth.includes('[점성 관계, ')
  }

  it('is there only from the first step of the evidence on, and only with astrology', async () => {
    expect(await has({})).toBe(true)
    expect(await has({ evidence: 2 })).toBe(true)
    expect(await has({ evidence: 0 })).toBe(false)
    expect(await has({ evidence: undefined })).toBe(false)
    expect(await has({ sources: { saju: true, astro: false } })).toBe(false)
    const needs = (sources: RawPersonOptions['sources'], evidence?: 0 | 1) =>
      personNeeds(DAEGU, { now: NOW, sources, evidence, lang: 'ko' }).map((n) => n.table)
    expect(needs(ASTRO, 1)).toContain('chart links')
    expect(needs(ASTRO, 0)).not.toContain('chart links')
    expect(needs({ saju: true, astro: false }, 1)).not.toContain('chart links')
  })

  it('does not change with the day it is read, the sex, or the talk about love', async () => {
    const all = await Promise.all([
      load(DAEGU),
      load(DAEGU, { now: new Date('2031-06-01T00:00:00Z') }),
      load({ ...DAEGU, sex: null } as SheetPerson),
      load(DAEGU, { love: false }),
    ])
    const [first, ...others] = all.map((raw) => tableOf(raw, 'ko'))
    for (const other of others) expect(other).toEqual(first)
    const child = born('2015-08-08', '09:30', 'busan')
    expect((await linksOf(child, 'ko')).length).toBeGreaterThan(9)
  })

  it.each([
    ['everything known', DAEGU],
    ['no time', { ...DAEGU, birthTime: '12:00', birthTimeUnknown: true }],
    ['no place', { ...DAEGU, birthCityUnknown: true }],
  ] as const)('the list of the tables notices a missing row: %s', async (_name, person) => {
    for (const lang of LANGS) {
      const opts = { now: NOW, sources: ASTRO, evidence: 1 as const }
      const needs = personNeeds(person, { ...opts, lang }).filter((n) => n.table === 'chart links')
      const { birth, today } = writeRawPerson(await load(person), lang)
      expect(gapsIn(needs, { birth, today })).toEqual([])
      const rows = tableOf(await load(person), lang)
      const needed = rows.slice(1).filter((r) => !/^(?:May|Wide|태어난 때에|태양)/.test(r))
      expect(needed.length).toBe(needs[0].rows.length)
      for (const row of needed)
        expect(gapsIn(needs, { birth: birth.replace(`\n${row}`, ''), today })).toHaveLength(1)
    }
  })
})

describe('chart links without a chart', () => {
  it('is no table at all', () => {
    expect(westernBirthRelations({ view: { sky: null } } as unknown as RawPerson, 'en')).toEqual([])
  })
})
