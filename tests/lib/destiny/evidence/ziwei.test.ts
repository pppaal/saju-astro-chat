/**
 * The Zi Wei relation tables (src/lib/destiny/evidence/ziwei.ts): every star, opposite and trine is what
 * charts made elsewhere say, and the overlaps equal a second count made here from the tables of
 * docs/doctrine/ziwei.md, without the engine's layers. Made-up births only.
 */
import { describe, expect, it } from 'vitest'
import { ziweiBirthRelations, ziweiTodayRelations } from '@/lib/destiny/evidence/ziwei'
import { gapsIn } from '@/lib/destiny/rawTables/check'
import { calendarSpans, type RawPerson } from '@/lib/destiny/rawTables/load'
import { type NeedOptions, ownNeeds } from '@/lib/destiny/rawTables/manifest'
import { ziweiChartOf } from '@/lib/destiny/rawTables/ziwei'
import type { SheetPerson } from '@/lib/destiny/sheetRows'
import type { ZiweiChart } from '@/lib/ziwei'
import reference from '../../ziwei/fixtures/iztro-charts.json'
import { chartOf } from '../../ziwei/support'

const LANGS = ['en', 'ko'] as const
type Lang = (typeof LANGS)[number]
const TODAY = '2026-12-31'
const PERSON: SheetPerson = {
  birthDate: '1990-05-03',
  birthTime: '09:10',
  birthTimeUnknown: false,
  birthCityUnknown: false,
  sex: 'female',
  timeZone: 'Asia/Seoul',
  latitude: 37.57,
  longitude: 126.98,
}
interface Given {
  today?: string
  love?: boolean
  chart?: ZiweiChart | null
}
function rawOf(over: Partial<SheetPerson> = {}, given: Given = {}): RawPerson {
  const person = { ...PERSON, ...over }
  const { today = TODAY, love = true, chart = ziweiChartOf(person) } = given
  const { months } = calendarSpans(today, { evidence: 1 })
  return {
    view: { person, today, who: { young: false, love } },
    ziwei: chart,
    monthsFrom: months.from,
    monthsEnd: months.through,
    evidence: 1,
  } as unknown as RawPerson
}
const linksOf = (raw: RawPerson, lang: Lang) => ziweiBirthRelations(raw, lang)[0][1]()
const overlapsOf = (raw: RawPerson, lang: Lang) => ziweiTodayRelations(raw, lang)[0][1]()

// ─── A second count, from the doctrine's tables ──────────────────────────────────────

const PALACES = {
  en: 'Life Siblings Spouse Children Wealth Health Travel Friends Career Property Well-being Parents',
  ko: '명궁 형제궁 부부궁 자녀궁 재백궁 질액궁 천이궁 노복궁 관록궁 전택궁 복덕궁 부모궁',
}
const HANJA = '命宮 兄弟 夫妻 子女 財帛 疾厄 遷移 僕役 官祿 田宅 福德 父母'.split(' ')
const STARS: Record<string, { en: string; ko: string }> = Object.fromEntries(
  [
    '紫微 Emperor 자미|天機 Strategist 천기|太陽 Sun 태양|武曲 Treasurer 무곡|天同 Harmony 천동',
    '廉貞 Integrity 염정|天府 Treasury 천부|太陰 Moon 태음|貪狼 Greedy_Wolf 탐랑|巨門 Great_Gate 거문',
    '天相 Minister 천상|天梁 Sheltering_Beam 천량|七殺 Seven_Killings 칠살|破軍 Army_Breaker 파군',
    '左輔 Left_Assistant 좌보|右弼 Right_Assistant 우필|文昌 Literary_Brilliance 문창',
    '文曲 Literary_Song 문곡|天魁 Day_Noble 천괴|天鉞 Night_Noble 천월|祿存 Stored_Wealth 녹존',
    '天馬 Sky_Horse 천마|擎羊 Ram_Blade 경양|陀羅 Spinning_Top 타라|火星 Fire_Star 화성',
    '鈴星 Bell_Star 영성|地空 Earth_Void 지공|地劫 Earth_Robbery 지겁',
  ]
    .join('|')
    .split('|')
    .map((x) => x.split(' '))
    .map(([hanja, en, ko]) => [hanja, { en: en.replace('_', ' '), ko }])
)
const SHA = '擎羊 陀羅 火星 鈴星 地空 地劫'.split(' ')
const MAIN = '紫微 天機 太陽 武曲 天同 廉貞 天府 太陰 貪狼 巨門 天相 天梁 七殺 破軍'.split(' ')
const CHANGES: Record<string, { en: string; ko: string }> = {
  祿: { en: 'Lu', ko: '화록' },
  權: { en: 'Quan', ko: '화권' },
  科: { en: 'Ke', ko: '화과' },
  忌: { en: 'Ji', ko: '화기' },
}
/** The star that takes Lu and the star that takes Ji, for the ten stems 甲 … 癸. */
const LU = '廉貞 天機 天同 太陰 貪狼 武曲 太陽 巨門 天梁 破軍'.split(' ')
const JI = '太陽 太陰 廉貞 巨門 天機 文曲 天同 文昌 武曲 貪狼'.split(' ')
const stemOfYear = (y: number) => (((y - 4) % 10) + 10) % 10
/** The stem of the first month (寅) of a year, and with it of the palace on 寅. */
const firstStem = (yearStem: number) => (yearStem * 2 + 2) % 10

/** Lunar months of 2026-06 to 2029-01: first day, lunar year, month — read from another calendar (ICU). */
const STARTS = `2026-06-15 2026 5|2026-07-14 2026 6|2026-08-13 2026 7|2026-09-11 2026 8|2026-10-11 2026 9
2026-11-09 2026 10|2026-12-09 2026 11|2027-01-08 2026 12|2027-02-07 2027 1|2027-03-08 2027 2|2027-04-07 2027 3
2027-05-06 2027 4|2027-06-05 2027 5|2027-07-04 2027 6|2027-08-02 2027 7|2027-09-01 2027 8|2027-09-30 2027 9
2027-10-29 2027 10|2027-11-28 2027 11|2027-12-28 2027 12|2028-01-27 2028 1|2028-02-25 2028 2|2028-03-26 2028 3
2028-04-25 2028 4|2028-05-24 2028 5|2028-07-08 2028 6|2028-08-20 2028 7|2028-09-19 2028 8|2028-10-18 2028 9
2028-11-16 2028 10|2028-12-16 2028 11|2029-01-15 2028 12`
/** The new moons that fall just after midnight in Korea are still the day before in China. */
const IN_CHINA: Record<string, string> = {
  '2026-10-11': '2026-10-10',
  '2027-02-07': '2027-02-06',
  '2028-01-27': '2028-01-26',
}
const monthsOf = (calendar: 'korean' | 'chinese') =>
  STARTS.split(/[|\n]/)
    .map((x) => x.split(' '))
    .map(([day, ...of]) => [(calendar === 'chinese' && IN_CHINA[day]) || day, ...of])
    .map(([from, year, month], i, all) => {
      const end = all[i + 1] && new Date(Date.parse(all[i + 1][0]) - 86_400_000)
      return { from, to: end ? end.toISOString().slice(0, 10) : '', year: +year, month: +month }
    })
    .slice(0, -1)
const spanOf = (m: { from: string; to: string }) =>
  `${m.from}~${m.from.slice(0, 4) === m.to.slice(0, 4) ? m.to.slice(5) : m.to}`

interface Hit {
  layer: 'birth' | 'decade' | 'year' | 'month'
  change: '祿' | '忌'
  star: string
  years: [number, number]
  when: string
}
/** What the chart alone says of a person: where each star stands (0 = life palace), and the first period. */
interface Facts {
  /** The lunar year, and the year of the date of birth. */
  birthYear: number
  civilYear: number
  lifeBranch: number
  bureau: number
  sex: 'male' | 'female' | null
  seatOf: Record<string, number>
  calendar: 'korean' | 'chinese'
}
const YEARS = { first: 2026, last: 2036 }
function countAgain({
  birthYear,
  civilYear,
  lifeBranch,
  bureau,
  sex,
  seatOf,
  calendar,
}: Facts): Hit[] {
  const own = stemOfYear(birthYear)
  const put = (layer: Hit['layer'], stem: number, years: Hit['years'], when: string): Hit[] => [
    { layer, change: '祿', star: LU[stem], years, when },
    { layer, change: '忌', star: JI[stem], years, when },
  ]
  const forward = (own % 2 === 0) === (sex === 'male')
  const hits = [
    ...put('birth', own, [-9999, 9999], ''),
    ...(sex
      ? Array.from({ length: 12 }, (_, k) => {
          const branch = (lifeBranch + (forward ? k : -k) + 24) % 12
          const from = birthYear + bureau - 1 + 10 * k
          const stem = (firstStem(own) + ((branch + 10) % 12)) % 10
          // The table of the periods ends with the one that starts before the age of 100.
          return from <= YEARS.last && from + 9 >= YEARS.first && from - civilYear < 100
            ? put('decade', stem, [from, from + 9], `${from}~${from + 9}`)
            : []
        }).flat()
      : []),
    ...Array.from({ length: YEARS.last - YEARS.first + 1 }, (_, i) => YEARS.first + i).flatMap(
      (y) => put('year', stemOfYear(y), [y, y], `${y}`)
    ),
    ...monthsOf(calendar).flatMap((m) =>
      put('month', (firstStem(stemOfYear(m.year)) + m.month - 1) % 10, [m.year, m.year], spanOf(m))
    ),
  ]
  return hits.filter((a) =>
    hits.some(
      (b) =>
        b.layer !== a.layer &&
        seatOf[b.star] === seatOf[a.star] &&
        b.years[0] <= a.years[1] &&
        a.years[0] <= b.years[1]
    )
  )
}
const LAYERS = {
  birth: { en: 'birth', ko: '타고난' },
  decade: { en: 'ten-year', ko: '대한' },
  year: { en: 'year', ko: '유년' },
  month: { en: 'month', ko: '유월' },
}
/** The rows taken apart again: 'Wealth / Sun / year / Lu / 2027'. */
const written = (rows: readonly string[]) =>
  rows.slice(1).flatMap((row) => {
    const [palace, ...stars] = row.split(' | ')
    return stars.flatMap((cell) => {
      const [star, text] = cell.split(': ')
      return text.split('; ').flatMap((part) => {
        const [layer, ...rest] = part.split(' ')
        return rest
          .join(' ')
          .split(' / ')
          .flatMap((kind) => {
            const [change, ...times] = kind.split(' ')
            const each = times.length ? times.join(' ').split(', ') : ['']
            return each.map((when) => [palace, star, layer, change, when].join(' / '))
          })
      })
    })
  })
const expected = (facts: Facts, lang: Lang, palaces = PALACES[lang].split(' ')) =>
  countAgain(facts).map(({ layer, change, star, when }) =>
    [
      palaces[facts.seatOf[star]],
      STARS[star][lang],
      LAYERS[layer][lang],
      CHANGES[change][lang],
      when,
    ].join(' / ')
  )

/** A chart of the other program, read into the same facts. */
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'
const factsOf = (want: (typeof reference.charts)[number]): Facts => {
  const rows = want.palaces.map((x) => x.split(/ \| ?/))
  const seat = (name: string) => HANJA.indexOf(name)
  const life = rows.find(([facts]) => facts.split(' ')[1] === '命宮')![0].split(' ')
  return {
    birthYear: Number(want.lunar.split('-')[0]),
    civilYear: Number(want.date.slice(0, 4)),
    lifeBranch: BRANCHES.indexOf(life[0][1]),
    bureau: Number(life[2]),
    sex: want.gender === 'male' ? 'male' : 'female',
    calendar: 'chinese',
    seatOf: Object.fromEntries(
      rows.flatMap(([facts, stars]) =>
        stars
          .split(' ')
          .filter(Boolean)
          .map((s) => [s.split(':')[0], seat(facts.split(' ')[1])])
      )
    ),
  }
}
const factsFromEngine = (c: ZiweiChart, sex: Facts['sex']): Facts => ({
  birthYear: c.birth.lunar.year,
  civilYear: Number(c.birth.civilDate.slice(0, 4)),
  lifeBranch: c.palaces[0].branch.index,
  bureau: c.bureau.number,
  sex,
  calendar: 'korean',
  seatOf: Object.fromEntries(c.palaces.flatMap((p, i) => p.stars.map((s) => [s.hanja, i]))),
})
const theirs = (want: (typeof reference.charts)[number]) =>
  chartOf(
    {
      birthDate: want.date,
      birthTime: want.time,
      gender: want.gender === 'male' ? 'male' : 'female',
      timezone: 'Asia/Shanghai',
    },
    { timeBasis: 'clock', lunarCalendar: 'chinese' }
  )

/** 'Career: Sun (Lu), sha Fire Star' taken apart. */
function cellOf(cell: string, lang: Lang) {
  const at = cell.indexOf(' ')
  const [palace, rest] = [cell.slice(0, at).replace(/:$/, ''), cell.slice(at + 1)]
  const [soft, sharp = ''] = rest.split(lang === 'en' ? /(?:, )?\bsha / : /(?:, )?살성 /)
  const list = (x: string) => (x ? x.split(', ') : [])
  return { palace, soft: list(soft), sharp: list(sharp) }
}
const seatsOf = (rows: readonly string[], lang: Lang) =>
  rows
    .slice(1)
    .map((row) => row.split(' | ').map((pair) => pair.split(' ↔ ').map((x) => cellOf(x, lang))))

describe('the palaces joined', () => {
  it('has all twelve palaces once, trines side by side and opposites across, by a count of its own', () => {
    for (const lang of LANGS) {
      const names = PALACES[lang].split(' ')
      const rows = seatsOf(linksOf(rawOf(), lang), lang)
      const at = rows.map((row) => row.map((pair) => pair.map((x) => names.indexOf(x.palace))))
      expect(at.flat(2).sort((a, b) => a - b)).toEqual(names.map((_, i) => i))
      for (const row of at) {
        for (const [left, right] of row) expect(Math.abs(left - right)).toBe(6)
        for (const side of [0, 1]) {
          const [first, ...others] = row.map((pair) => pair[side])
          const trines = [4, 8].map((n) => (first + n) % 12)
          expect(others.sort((a, b) => a - b)).toEqual(trines.sort((a, b) => a - b))
        }
      }
    }
  })
  it.each(reference.charts.map((c) => [`${c.date} ${c.time} ${c.gender}`, c] as const))(
    'puts each star where another program puts it: %s',
    (_name, want) => {
      const raw = rawOf({ birthDate: want.date }, { chart: theirs(want) })
      for (const lang of LANGS) {
        const cells = seatsOf(linksOf(raw, lang), lang).flat(2)
        for (const given of want.palaces) {
          const [facts, stars] = given.split(/ \| ?/)
          const cell = cells.find(
            (x) => x.palace === PALACES[lang].split(' ')[HANJA.indexOf(facts.split(' ')[1])]
          )!
          const own = stars
            .split(' ')
            .map((x) => x.split(':'))
            .filter(([hanja]) => STARS[hanja])
          const said = ([hanja, change]: string[]) =>
            `${STARS[hanja][lang]}${change ? `${lang === 'en' ? ' ' : ''}(${CHANGES[change][lang]})` : ''}`
          const empty = !own.some(([hanja]) => MAIN.includes(hanja))
          const none = lang === 'en' ? 'no main star' : '주성 없음'
          expect([...cell.soft].sort()).toEqual(
            [...(empty ? [none] : []), ...own.filter(([x]) => !SHA.includes(x)).map(said)].sort()
          )
          expect([...cell.sharp].sort()).toEqual(
            own
              .filter(([x]) => SHA.includes(x))
              .map(said)
              .sort()
          )
        }
      }
    }
  )
  it('never has two empty palaces across from each other, so there is always a star to borrow', () => {
    for (const want of reference.charts)
      for (const pair of seatsOf(linksOf(rawOf({}, { chart: theirs(want) }), 'ko'), 'ko').flat())
        expect(pair.filter((x) => x.soft[0] === '주성 없음').length).toBeLessThan(2)
  })
})

describe('the overlaps', () => {
  it.each(
    reference.charts
      .filter((c) => c.date < TODAY)
      .map((c) => [`${c.date} ${c.time} ${c.gender}`, c] as const)
  )('equal a second count from the chart of another program: %s', (_name, want) => {
    const raw = rawOf({ birthDate: want.date, sex: want.gender as 'male' }, { chart: theirs(want) })
    for (const lang of LANGS)
      expect(written(overlapsOf(raw, lang)).sort()).toEqual(expected(factsOf(want), lang).sort())
  })
  it('equal the second count for 240 other births, with and without the sex, and never throw', () => {
    let seed = 20261231
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      return Math.floor((seed / 0x7fffffff) * n)
    }
    const two = (n: number) => String(n).padStart(2, '0')
    for (let i = 0; i < 240; i++) {
      const over: Partial<SheetPerson> = {
        birthDate: `${1948 + random(74)}-${two(1 + random(12))}-${two(1 + random(28))}`,
        birthTime: `${two(random(24))}:${two(random(60))}`,
        sex: (['male', 'female', undefined] as const)[random(3)],
      }
      const raw = rawOf(over, { love: random(2) === 0 })
      const facts = factsFromEngine(raw.ziwei!, over.sex ?? null)
      for (const lang of LANGS) {
        const names = PALACES[lang].split(' ')
        if (!raw.view.who.love) names[2] = lang === 'en' ? 'One-to-One' : '일대일 관계궁'
        const said = overlapsOf(raw, lang)
        expect(said.length).toBeGreaterThan(1)
        // One-to-one relationships have a name of two words in Korean: the palace is the whole first cell.
        expect(written(said).sort()).toEqual(expected(facts, lang, names).sort())
        expect(linksOf(raw, lang)).toHaveLength(3)
      }
    }
  })
  it('counts the year of the months that are over, on the day before and on Lunar New Year', () => {
    const head = (today: string) => overlapsOf(rawOf({}, { today }), 'ko')[0]
    expect(head('2027-02-06')).toContain('유년 2026~2036,')
    expect(head('2027-02-07')).toContain('유년 2026~2037,')
    expect(head('2027-02-07')).toContain('(설 2027-02-07, 2028-01-27, 2029-02-13)')
  })
  it('says nothing of ten-year periods when the sex is not known', () => {
    const raw = rawOf({ sex: undefined })
    expect(overlapsOf(raw, 'ko').join('\n')).not.toContain('대한')
    expect(overlapsOf(raw, 'en').join('\n')).not.toContain('ten-year')
  })
})

/** The sentences of three made-up people, worked out by hand from their charts. */
describe('what is written', () => {
  // Born before Lunar New Year 1991: the year is still 1990 (庚, Lu on the Sun, Ji on Harmony). First period
  // from 1995, forward, so 2025~2034 stands on 庚辰 and lands on the same two stars.
  const WINTER = { birthDate: '1991-01-20', birthTime: '23:40', sex: 'male' } as const
  // Born in the leap fourth month of 2001 (辛, Lu on the Great Gate, Ji on Literary Brilliance).
  const LEAP = { birthDate: '2001-06-05', birthTime: '14:20', sex: 'female' } as const

  it('names the palaces, the stars and what was given at birth', () => {
    expect(linksOf(rawOf(WINTER), 'ko').slice(1)).toEqual([
      '명궁 천기, 천괴, 살성 화성 ↔ 천이궁 천량, 천월, 살성 타라 | 관록궁 거문 ↔ 부부궁 태양(화록), 우필, 살성 지공, 지겁 | 재백궁 천동(화기), 살성 경양 ↔ 복덕궁 태음(화과), 좌보, 살성 영성',
      '형제궁 파군 ↔ 노복궁 염정, 천상 | 전택궁 탐랑, 문곡 ↔ 자녀궁 무곡(화권), 문창 | 질액궁 칠살, 녹존, 천마 ↔ 부모궁 자미, 천부',
    ])
    expect(linksOf(rawOf(LEAP), 'en')[1]).toBe(
      'Life: no main star, sha Ram Blade, Fire Star ↔ Travel: Strategist, Sheltering Beam, sha Earth Void | Career: Sun (Quan), Great Gate (Lu), Night Noble ↔ Spouse: no main star, sha Spinning Top | Wealth: no main star, Day Noble, sha Earth Robbery ↔ Well-being: Harmony, Moon'
    )
  })
  it('puts birth, ten years, year and month on one star side by side, each with its own time', () => {
    expect(overlapsOf(rawOf(WINTER), 'ko')).toContain(
      '재백궁 | 천동: 타고난 화기; 대한 화기 2025~2034; 유년 화록 2026, 2036 / 화기 2030; 유월 화록 2026-08-13~09-10, 2027-06-05~07-03, 2028-03-26~04-24 / 화기 2026-12-09~2027-01-07, 2027-09-30~10-28, 2028-08-20~09-18'
    )
    expect(overlapsOf(rawOf(LEAP), 'en')).toContain(
      'Friends | Literary Brilliance: birth Ji; ten-year Ji 2033~2042; year Ji 2031; month Ji 2027-01-08~02-06, 2027-10-29~11-27, 2028-09-19~10-17'
    )
  })
  it('tells the same palace from the same star, and gives the long leap month its real end', () => {
    expect(overlapsOf(rawOf(WINTER), 'ko')).toContain(
      '전택궁 | 탐랑: 유년 화록 2028; 유월 화록 2028-05-24~07-07 / 화기 2028-11-16~12-15 | 문곡: 유월 화기 2028-07-08~08-19'
    )
  })
  it('says what it counted, and says it as fact: no good, bad, lucky or advice', () => {
    for (const lang of LANGS)
      for (const over of [WINTER, LEAP, {}]) {
        const text = [...linksOf(rawOf(over), lang), ...overlapsOf(rawOf(over), lang)].join('\n')
        expect(text).toMatch(lang === 'en' ? /calculated facts/ : /계산한 사실/)
        expect(text).not.toMatch(
          /길하|흉하|좋은|나쁜|유리|불리|조심|기운|흐름|에너지|\b(good|bad|lucky|favou?rable|strong|weak|energy|flow|should)\b/i
        )
        if (lang === 'en') expect(text).not.toMatch(/[가-힣一-鿿]/)
      }
  })
  it('names the marriage palace by its other name where love is not read', () => {
    const text = (lang: Lang) => {
      const raw = rawOf({}, { love: false })
      return [...linksOf(raw, lang), ...overlapsOf(raw, lang)].join('\n')
    }
    expect(text('ko')).toContain('일대일 관계궁')
    expect(text('ko')).not.toContain('부부궁')
    expect(text('en')).toContain('One-to-One')
    expect(text('en')).not.toContain('Spouse')
  })
})

describe('where the tables cannot be', () => {
  const both = { saju: true, astro: true }
  const ours = (over: Partial<SheetPerson>, opts: Partial<NeedOptions> = {}) =>
    ownNeeds(
      { ...PERSON, ...over },
      {
        sources: both,
        lang: 'ko',
        now: new Date(`${TODAY}T03:00:00Z`),
        ziwei: true,
        evidence: 1,
        ...opts,
      }
    ).filter((n) => n.table === 'ziwei links' || n.table === 'ziwei overlaps')

  it('writes none and asks for none without a time of birth or a year the calendar holds', () => {
    for (const over of [{ birthTimeUnknown: true }, { birthDate: '1899-05-03' }]) {
      const raw = rawOf(over)
      expect(raw.ziwei).toBeNull()
      expect([...ziweiBirthRelations(raw, 'ko'), ...ziweiTodayRelations(raw, 'ko')]).toEqual([])
      expect(ours(over)).toEqual([])
    }
  })
  it('asks for none with one system alone or without the evidence', () => {
    expect(ours({}, { sources: { saju: true, astro: false } })).toEqual([])
    expect(ours({}, { sources: { saju: false, astro: true } })).toEqual([])
    expect(ours({}, { evidence: 0 })).toEqual([])
    expect(ours({}, { evidence: undefined })).toEqual([])
  })
  it('finds both tables where they are asked for, and sees when one or half of one is lost', () => {
    const raw = rawOf()
    const [links, overlaps] = [linksOf(raw, 'ko'), overlapsOf(raw, 'ko')]
    const gaps = (birth: string[], today: string[]) =>
      gapsIn(ours({}), { birth: birth.join('\n'), today: today.join('\n') }).map((g) => g.table)
    expect(ours({})).toHaveLength(2)
    expect(gaps(links, overlaps)).toEqual([])
    expect(gaps([], overlaps)).toEqual(['ziwei links'])
    expect(gaps(links.slice(0, 2), overlaps)).toEqual(['ziwei links'])
    expect(gaps(links, overlaps.slice(0, 1))).toEqual(['ziwei overlaps'])
  })
})
