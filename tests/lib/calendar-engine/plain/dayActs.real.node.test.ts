/**
 * "What to do, what to leave, and why" (dayActs) with the real engine, made-up people only.
 *
 *  - the January 2027 of one person is written down word for word (dayActs.golden.json);
 *  - 20 fixed births, two months each: the lead agrees with the mark, two rows never share a part of
 *    life, a line comes back at most once in a hundred, the best day's line stands on no other day;
 *  - every because is proven again from dayFacts and the birth pillars, by a second reader below that
 *    does not use the picker;
 *  - weekends, holidays, unknown birth time, under 19, both languages.
 *
 * @vitest-environment node
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { it, expect, vi, beforeAll } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
const { buildCalendar } = await import('@/lib/calendar-engine/index')
const { assembleMonthTiers } = await import('@/app/calendar/assembleTiers')
const { plainMonthFromAssembled, plainNatalOf, balanceStableFor } =
  await import('@/app/calendar/plainMonthServer')
const { honestyViolations } = await import('@/lib/calendar-engine/plain/plainCalendar')
const { ANIMAL, ELEMENT_WORD, STEM_ELEMENT } =
  await import('@/lib/calendar-engine/plain/dayCrossWords')
const { BEST_LINES, DO_LINES, LEAVE_LINES } =
  await import('@/lib/calendar-engine/plain/dayActWords')
const { lunarYearAnimal } = await import('@/lib/calendar-engine/plain/lunarYearAnimal')
const { longestSpan } = await import('@/lib/calendar-engine/plain/hourSpan')
const { actRows, foldReasons } = await import('@/lib/calendar-engine/plain/dayAnswer')
const { BRANCH_ELEMENT_KO, CHEONEUL_GWIIN_MAP } = await import('@/lib/saju/constants')

type PlainMonth = ReturnType<typeof plainMonthFromAssembled>
type Lang = 'en' | 'ko'
type Pillar = 'year' | 'month' | 'day' | 'time'
type Row = readonly [string, string, ...string[]]

const NOW = new Date('2026-12-24T18:00:00Z')
const GOLDEN = join(__dirname, 'dayActs.golden.json')

const ZONES = [
  [41.8781, -87.6298, 'America/Chicago'],
  [34.0522, -118.2437, 'America/Los_Angeles'],
  [40.7128, -74.006, 'America/New_York'],
  [39.7392, -104.9903, 'America/Denver'],
] as const
const birth = (
  birthDate: string,
  birthTime: string,
  zone: number,
  gender: 'male' | 'female',
  birthTimeUnknown = false
) => ({
  birthDate,
  birthTime,
  gender,
  latitude: ZONES[zone][0],
  longitude: ZONES[zone][1],
  timeZone: ZONES[zone][2],
  birthTimeUnknown,
})

const A = birth('1994-03-12', '14:20', 0, 'female')
/** 20 made-up births. The last four without a birth time; 2012 and 2009 are under 19. */
const BIRTHS = [
  A,
  birth('1979-12-30', '23:40', 1, 'male'),
  birth('2000-07-21', '08:05', 2, 'male'),
  birth('1994-08-19', '09:55', 3, 'female'),
  birth('1991-10-06', '06:15', 2, 'male'),
  birth('2012-05-17', '17:30', 0, 'female'),
  birth('1966-02-04', '03:10', 2, 'female'),
  birth('1985-09-08', '20:45', 1, 'male'),
  birth('1958-06-23', '11:35', 0, 'female'),
  birth('2009-11-14', '07:50', 1, 'male'),
  birth('1972-04-02', '00:25', 3, 'male'),
  birth('1997-01-19', '16:05', 2, 'female'),
  birth('2003-08-08', '13:15', 1, 'female'),
  birth('1949-10-27', '05:40', 0, 'male'),
  birth('1988-02-29', '19:55', 2, 'female'),
  birth('1983-05-11', '22:10', 3, 'male'),
  birth('1988-11-03', '12:00', 3, 'male', true),
  birth('2003-01-27', '12:00', 2, 'female', true),
  birth('1994-03-14', '12:00', 0, 'male', true),
  birth('1975-07-30', '12:00', 1, 'female', true),
]
const MONTHS = ['2026-12', '2027-01', '2027-07', '2027-11', '2027-05']

interface Case {
  b: (typeof BIRTHS)[number]
  ym: string
  en: PlainMonth
  ko: PlainMonth
  facts: Map<string, NonNullable<Awaited<ReturnType<typeof buildCalendar>>[number]['dayFacts']>>
  natal: ReturnType<typeof plainNatalOf>
  stable: boolean
}

async function build(b: Case['b'], ym: string): Promise<Case> {
  const [y, m] = ym.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const natal = await buildNatalContext({ ...b, now: NOW })
  const cells = await buildCalendar(
    natal,
    { start: `${ym}-01T00:00:00.000Z`, end: `${ym}-${last}T23:59:59.999Z`, granularity: 'day' },
    { includeEvidence: false }
  )
  const pn = plainNatalOf(natal, b, b.birthTimeUnknown)
  const stable = balanceStableFor(b, b.birthTimeUnknown)
  const month = async (lang: Lang) => {
    const a = await assembleMonthTiers({
      natal,
      cells,
      lang,
      birthYear: Number(b.birthDate.slice(0, 4)),
      targetYear: y,
      targetMonth: m,
      targetDay: 1,
      targetDayIso: `${ym}-01`,
      sex: b.gender === 'male' ? '남' : '여',
      birthDisplay: '',
      whoBirthLine: '',
      place: '',
      focusDayCell: null,
      now: NOW,
      scope: 'month',
    })
    return plainMonthFromAssembled({
      locale: lang,
      month: a.month!,
      cells,
      dayMasterStem: a.user.ilgan.hanja,
      timeZone: b.timeZone,
      timeUnknown: b.birthTimeUnknown,
      balanceStable: stable,
      natal: pn,
    })
  }
  return {
    b,
    ym,
    en: await month('en'),
    ko: await month('ko'),
    facts: new Map(cells.map((c) => [c.datetime.slice(0, 10), c.dayFacts!])),
    natal: pn,
    stable,
  }
}

const ageOn = (born: string, iso: string) =>
  Number(iso.slice(0, 4)) - Number(born.slice(0, 4)) - (iso.slice(5) < born.slice(5) ? 1 : 0)
const isFree = (iso: string) =>
  [0, 6].includes(new Date(`${iso}T12:00:00Z`).getUTCDay()) ||
  /(?:12-24|12-25|12-31|01-01|01-18|07-05|05-31|11-11|11-25|11-26)$/.test(iso)
const animalOf = (word: string) => Object.keys(ANIMAL).find((b) => ANIMAL[b].en === word)
const elementOf = (word: string) =>
  Object.keys(ELEMENT_WORD).find((e) => ELEMENT_WORD[e as keyof typeof ELEMENT_WORD].en === word)
const rows = (t: Readonly<Record<string, Readonly<Record<'week' | 'free', readonly Row[]>>>>) =>
  Object.values(t).flatMap((x) => [...x.week, ...x.free])

const SIGN_OF: ReadonlyArray<readonly [string, Pillar]> = [
  ['your birth year and family sign', 'year'],
  ['your birth year in saju and your family sign', 'year'],
  ['your birth month and work sign', 'month'],
  ['your birth month and school sign', 'month'],
  ['your birth day and sign for close people', 'day'],
  ['your birth day (close people)', 'day'],
  ['your birth hour and project sign', 'time'],
]
const OF = `(${SIGN_OF.map(([w]) => w.replace(/[()]/g, '\\$&')).join('|')})`
/** What the page calls a tie between two animals, and the kinds it may stand for. */
const TIES: ReadonlyArray<readonly [RegExp, 'do' | 'leave', readonly string[]]> = [
  [/classic (?:match for|pair)|hand in hand with/, 'do', ['지지육합']],
  [/a good match|goes well with/, 'do', ['반합', '지지삼합']],
  [/opposite|goes against/, 'leave', ['지지충']],
  [/a bad match|get along/, 'leave', ['원진']],
  [/awkward match|mix well with/, 'leave', ['지지형', '지지해', '지지파']],
]
const THEME: Record<string, readonly [string, string]> = {
  talk: ['saying what you think', 'too much talk'],
  things: ['getting things done', 'errands that pile up'],
  duty: ['keeping promises', 'duties that pile up'],
  learn: ['learning and being looked after', 'overthinking'],
  friends: ['friends', 'rivals'],
}
const TOPIC: Record<string, string> = {
  식신: 'talk',
  상관: 'talk',
  편재: 'things',
  정재: 'things',
  편관: 'duty',
  정관: 'duty',
  편인: 'learn',
  정인: 'learn',
  비견: 'friends',
  겁재: 'friends',
}

/**
 * A second reader: takes the English sentence apart and checks every piece against the facts. null: true.
 * It knows nothing of the picker; a sentence it does not understand is a mistake too.
 */
function prove(sentence: string, side: 'do' | 'leave', c: Case, iso: string): string | null {
  const f = c.facts.get(iso)!
  const p = c.natal.pillars
  const X = ANIMAL[f.pillar.branch].en
  const e = STEM_ELEMENT[f.pillar.stem]
  const E = ELEMENT_WORD[e].en
  const O = ELEMENT_WORD[STEM_ELEMENT[p.day[0]]].en
  const { primary, secondary, avoid } = c.natal.evidence.yongsin
  const helps = [primary, secondary].filter(Boolean)
  const heavyOnes = [...new Set(avoid)].filter((x) => !helps.includes(x))
  const parts = (['year', 'month', 'day', 'time'] as Pillar[]).flatMap((k) => {
    const x = p[k]
    return x ? [STEM_ELEMENT[x[0]], BRANCH_ELEMENT_KO[x[1]]] : []
  })
  const groups = c.en.days.find((d) => d.iso === iso)!.ev!.groups
  const counted = (key: RegExp, text: (t: string) => boolean) =>
    groups.some(
      (g) => key.test(g.key) && text(g.text) && g.tag.dir === (side === 'do' ? 'lift' : 'pull')
    )

  // The name of the day in front, then the sentence itself.
  const named = /^It’s an? (\w+)(?: (\w+))? day(?:\. |(?=,))/.exec(sentence)
  if (named && ![named[1], named[2]].filter(Boolean).every((w) => w === X || w === E))
    return `wrong day: ${sentence}`
  let s = named ? sentence.slice(named[0].length) : sentence

  // 'No other good day in January has both.': counted here, over the whole month.
  const only = / No other good day in \w+ has both\.$/.exec(s)
  if (only) {
    const both = c.en.days.filter((d) => {
      const x = c.facts.get(d.iso)!
      return (
        (d.k === 'good' || d.k === 'best') &&
        helps.includes(STEM_ELEMENT[x.pillar.stem] as never) &&
        CHEONEUL_GWIIN_MAP[p.day[0]].includes(x.pillar.branch)
      )
    })
    if (both.length !== 1 || both[0].iso !== iso) return `not the only one: ${s}`
    s = s.slice(0, only.index)
  }

  // The element in front of a second reason. Behind 'but' stands the side that won.
  const front =
    /^(?:(\w+) (suits you best of all|suits you|is a good element for you), (and|but) |(Even) on an? ([A-Z]\w+) day, |(\w+) isn’t one of your best elements, but |You don’t need more (\w+), and )/.exec(
      s
    )
  if (front) {
    const [all, good, how, join, even, evenE, other, enough] = front
    if ((good ?? evenE ?? other ?? enough) !== E) return `wrong element: ${s}`
    if (!c.stable) return `unsure balance: ${s}`
    const kind = good || even
    if (kind && !helps.includes(e)) return `does not suit: ${s}`
    if (how === 'suits you best of all' && primary !== e) return `not the best: ${s}`
    if (kind && side !== (join === 'and' ? 'do' : 'leave')) return `wrong way: ${s}`
    if (other && (helps.includes(e) || side !== 'do')) return `wrong but: ${s}`
    if (enough && (!heavyOnes.includes(e) || side !== 'leave')) return `needed: ${s}`
    s = s.slice(all.length)
    s = s.charAt(0).toUpperCase() + s.slice(1)
  }

  // Two animals.
  const pillarOf = (words: string) => SIGN_OF.find(([w]) => w === words.toLowerCase().trim())![1]
  const sign = (words: string, animal: string): string | null => {
    const pillar = pillarOf(words)
    if (c.natal.pillarAlts.some((a) => a.pillar === pillar)) return `unsure pillar: ${s}`
    if (p[pillar]?.[1] !== animalOf(animal)) return `wrong sign: ${s}`
    if (pillar === 'year' && /in saju/.test(words) === (lunarYearAnimal(c.b.birthDate) === animal))
      return `wrong year animal: ${s}`
    return null
  }
  let m =
    new RegExp(`^(The) (\\w+) (is .+?) the (\\w+), ${OF}\\.$`).exec(s) ??
    new RegExp(`^(, )()(.+?) the (\\w+), ${OF}\\.$`).exec(s) ??
    new RegExp(`^(A|An) (\\w+) day (.+?) the (\\w+), ${OF}\\.$`).exec(s) ??
    new RegExp(`^()(\\w+) and \\w+ (.+?), and the (\\w+) is ${OF}\\.$`).exec(s)
  if (!m) {
    const turned = new RegExp(`^${OF} is the (\\w+), (.+?) the (\\w+)\\.$`, 'i').exec(s)
    if (turned)
      m = [s, '', turned[4], turned[3], turned[2], turned[1]] as unknown as RegExpExecArray
  }
  if (m) {
    const [, , x, words, y, of] = m
    if (x && x !== X) return `wrong animal: ${s}`
    const bad = sign(of, y)
    if (bad) return bad
    const kinds = f.relations.filter((r) => r.natalPillar === pillarOf(of)).map((r) => r.kind)
    const tie = TIES.find(([re]) => re.test(words))
    return tie && tie[1] === side && kinds.some((k) => tie[2].includes(k))
      ? null
      : `wrong tie: ${s} (${kinds.join()})`
  }
  m =
    new RegExp(`^The (\\w+) is ${OF} too, and two of a kind crowd each other\\.$`).exec(s) ??
    new RegExp(`^The (\\w+) is already ${OF}, and two alike crowd each other\\.$`).exec(s) ??
    new RegExp(`^Two of a kind crowd each other, and the (\\w+) is ${OF} too\\.$`).exec(s) ??
    new RegExp(`^()?, like ${OF}, and two alike crowd each other\\.$`).exec(s)
  if (m) {
    if (side !== 'leave' || (m[1] && m[1] !== X)) return `wrong twin: ${s}`
    return sign(m[2], X)
  }
  m = new RegExp(
    `^(\\w+) and (\\w+) \\(${OF}\\) add up to (\\w+), which your birth chart doesn’t need\\.$`
  ).exec(s)
  if (m) {
    const [, x, y, of, made] = m
    const bad = sign(of, y)
    if (bad) return bad
    const rel = f.relations.filter((r) => r.natalPillar === pillarOf(of))
    return side === 'leave' &&
      x === X &&
      c.stable &&
      heavyOnes.includes(elementOf(made) as never) &&
      rel.some(
        (r) => ['지지육합', '반합', '지지삼합'].includes(r.kind) && MADE[made].test(pairOf(x, y))
      )
      ? null
      : `wrong pair: ${s}`
  }

  // Helper animals.
  const helpers = CHEONEUL_GWIIN_MAP[p.day[0]].map((b: string) => ANIMAL[b].en)
  m =
    /^The (\w+) is one of your two helper animals\.$/.exec(s) ??
    /^Your birth day comes with two helper animals, and the (\w+) is one\.$/.exec(s)
  if (m) return side === 'do' && m[1] === X && helpers.includes(X) ? null : `wrong helper: ${s}`
  m = /^Your two helper animals are the (\w+) and the (\w+)\.$/.exec(s)
  if (m)
    return side === 'do' &&
      helpers.includes(X) &&
      [m[1], m[2]].sort().join() === [...helpers].sort().join()
      ? null
      : `wrong helpers: ${s}`

  // What the element means for this birthday.
  const topic = TOPIC[f.tenGod]
  const w = THEME[topic][side === 'do' ? 0 : 1]
  const alike = side === 'do' ? 'two alike make a day for friends' : `two alike can mean ${w}`
  const means =
    E === O
      ? [
          `You were born on ${an(O)} day too, and ${alike}.`,
          `${O} is your own element, and ${alike}.`,
          `Your birthday and this day are both ${O}, and that ${side === 'do' ? 'is good for friends' : `can mean ${w}`}.`,
          `. You were born on one too, and ${alike}.`,
          `, like the day you were born, and ${alike}.`,
        ]
      : [
          `For someone born on ${an(O)} day, ${an(E)} day ${side === 'do' ? 'is for' : 'can mean'} ${w}.`,
          `You were born on ${an(O)} day, so ${E} ${side === 'do' ? 'stands for' : 'can mean'} ${w}.`,
          `With ${O} as your own element, ${E} ${side === 'do' ? 'is for' : 'can bring'} ${w}.`,
          `${E} days ${side === 'do' ? 'are for' : 'can bring'} ${w} when your own element is ${O}.`,
          `For ${an(O)} birthday, that${side === 'do' ? '’s a day for' : ' can mean'} ${w}.`,
          `, and for ${an(O)} birthday that${side === 'do' ? '’s a day for' : ' can mean'} ${w}.`,
          ...(side === 'do' && c.en.days.find((d) => d.iso === iso)!.k === 'easy'
            ? [
                `Even on a slow day, ${E} is your element for ${w}.`,
                `The day is slow, but for someone born on ${an(O)} day ${E} is still good for ${w}.`,
                `One good side: with ${O} as your own element, ${E} is for ${w}.`,
              ]
            : []),
        ]
  const unsureOwn = c.natal.pillarAlts.some(
    (a) => a.pillar === 'day' && STEM_ELEMENT[a.alt[0]] !== STEM_ELEMENT[p.day[0]]
  )
  if (means.some((t) => t === s || t === `. ${s}`))
    return unsureOwn ? `unsure birth element: ${s}` : null

  // Why the element makes the day good or slow.
  m =
    /^(\d) of the (\d) parts of your birth chart are ([\w, ]+?)(?:, and (\w+) balances them| already, so one more (\w+) day is too much)\.$/.exec(
      s
    ) ??
    /^More ()()()()(\w+) is too much: (\d) of the (\d) parts of your birth chart are ([\w, ]+?) already\.$/.exec(
      s
    )
  if (m) {
    const [n, of, names] = m[6] ? [m[6], m[7], m[8]] : [m[1], m[2], m[3]]
    const list = names.split(/, | or /).map(elementOf)
    const count = parts.filter((x) => list.includes(x)).length
    return c.stable &&
      Number(n) === count &&
      Number(of) === parts.length &&
      count * 2 >= parts.length &&
      list.every((x) => heavyOnes.includes(x as never)) &&
      (m[4]
        ? side === 'do' && m[4] === E && helps.includes(e)
        : side === 'leave' && m[5] === E && heavyOnes.includes(e))
      ? null
      : `wrong count: ${s}`
  }
  m =
    /^(More than half|Half) of your birth chart is ([\w, ]+?)(?:, and (\w+) evens that out|, so you don’t need more (\w+))\.$/.exec(
      s
    )
  if (m) {
    const list = m[2].split(/, | or /).map(elementOf)
    const twice = parts.filter((x) => list.includes(x)).length * 2
    return c.stable &&
      list.every((x) => heavyOnes.includes(x as never)) &&
      (m[1] === 'Half' ? twice === parts.length : twice > parts.length) &&
      (m[3]
        ? side === 'do' && m[3] === E && helps.includes(e)
        : side === 'leave' && m[4] === E && heavyOnes.includes(e))
      ? null
      : `wrong share: ${s}`
  }
  m =
    /^(?:None|Only (1)) of the (\d) parts of your birth chart is (\w+), so an? (\w+) day helps\.$/.exec(
      s
    )
  if (m)
    return c.stable &&
      side === 'do' &&
      helps.includes(e) &&
      m[3] === E &&
      m[4] === E &&
      Number(m[2]) === parts.length &&
      parts.filter((x) => x === e).length === Number(m[1] ?? 0)
      ? null
      : `wrong count: ${s}`
  const second = helps.find((x) => x !== e)
  const good = [
    `${E} is the element that helps your birth chart ${primary === e ? 'most' : 'too'}.`,
    `Of the five elements, ${E} helps you ${primary === e ? 'most' : 'second most'}.`,
    ...(second
      ? [`${E} is one of the two elements that suit you best, next to ${ELEMENT_WORD[second].en}.`]
      : []),
  ]
  if (good.includes(s))
    return c.stable && side === 'do' && helps.includes(e) ? null : `wrong help: ${s}`
  if (
    [`${E} works well in your birth chart.`, `Your birth chart gets on well with ${E}.`].includes(s)
  )
    return c.stable && side === 'do' && !helps.includes(e) ? null : `wrong: ${s}`
  if (
    [
      `Your birth chart doesn’t need more ${E}.`,
      `More ${E} doesn’t help your birth chart.`,
    ].includes(s)
  )
    return c.stable && side === 'leave' && heavyOnes.includes(e) ? null : `wrong: ${s}`
  if (
    [
      `${E} doesn’t sit easily in your birth chart.`,
      `${E} isn’t a good fit for your birth chart.`,
    ].includes(s)
  )
    return c.stable && side === 'leave' && !helps.includes(e) ? null : `wrong: ${s}`
  const over: Record<string, string> = {
    Metal: 'cuts',
    Wood: 'breaks up',
    Earth: 'dams up',
    Water: 'puts out',
    Fire: 'melts',
  }
  const hard: Record<string, string[]> = {
    duty: [
      `${E} ${over[E]} ${O}, and you were born on ${an(O)} day.`,
      `You were born on ${an(O)} day, and ${E} ${over[E]} ${O}.`,
      `${O} is your own element, and ${E} ${over[E].replace(/^(\w+)( up| out)?$/, '$1 it$2')}.`,
    ],
    things: [
      `${E} takes effort for someone born on ${an(O)} day.`,
      `You were born on ${an(O)} day, and ${E} is hard work for ${O}.`,
    ],
    talk: [
      `${E} takes a lot out of someone born on ${an(O)} day.`,
      `You were born on ${an(O)} day, and ${E} uses ${O} up.`,
    ],
  }
  if (hard[topic]?.includes(s)) return side === 'leave' && !helps.includes(e) ? null : `wrong: ${s}`

  // A named day, a stage, or only small things: counted by the engine on that side.
  m = /^Korean astrology calls it an? “(.+)” for you: .+\.$/.exec(s)
  if (m) return counted(/^marker:/, (t) => t === m![1]) ? null : `not counted: ${s}`
  m = /^In your birth chart that day is (.+)\.$/.exec(s)
  if (m) return counted(/^stage$/, (t) => t.includes(`(${m![1]})`)) ? null : `not counted: ${s}`
  if (/^(?:No single big reason: several|Several) small/.test(s))
    return /against it/.test(s) === (side === 'leave') ? null : `wrong side: ${s}`
  return `not understood: ${s}`
}
/** Which pairs of animals add up to which element (the six pairs and the four teams). */
const MADE: Record<string, RegExp> = {
  Wood: /^(?:Pig Tiger|Pig Rabbit|Goat Rabbit|Goat Pig)$/,
  Fire: /^(?:Dog Rabbit|Horse Tiger|Dog Horse|Dog Tiger)$/,
  Earth: /^(?:Ox Rat|Goat Horse)$/,
  Metal: /^(?:Dragon Rooster|Rooster Snake|Ox Rooster|Ox Snake)$/,
  Water: /^(?:Monkey Snake|Monkey Rat|Dragon Rat|Dragon Monkey)$/,
}
const pairOf = (x: string, y: string) => [x, y].sort().join(' ')
const an = (w: string) => `${/^[AEIOU]/.test(w) ? 'an' : 'a'} ${w}`

describeRealEphemeris('dayActs with the real engine', () => {
  const cases: Case[] = []
  beforeAll(async () => {
    for (let i = 0; i < BIRTHS.length; i++) {
      cases.push(await build(BIRTHS[i], i === 0 ? '2027-01' : MONTHS[i % MONTHS.length]))
      cases.push(await build(BIRTHS[i], i === 0 ? '2026-12' : MONTHS[(i + 1) % MONTHS.length]))
    }
  }, 240_000)

  const each = (fn: (c: Case, d: PlainMonth['days'][number], L: Lang) => void) => {
    for (const c of cases)
      for (const L of ['en', 'ko'] as const) for (const d of c[L].days) fn(c, d, L)
  }
  const sideOf = (k: string) =>
    k === 'good' || k === 'best' ? 'do' : k === 'easy' ? 'leave' : null

  it('one person, January 2027, word for word (EN and KO)', () => {
    const c = cases[0]
    const now = Object.fromEntries(
      (['en', 'ko'] as const).map((L) => [
        L,
        {
          who: c[L].key?.who?.text,
          under: c[L].key?.under,
          days: Object.fromEntries(
            c[L].days.map((d) => [
              d.iso,
              {
                k: d.k,
                name: d.acts?.name,
                mark: d.acts?.mark,
                [d.acts?.lead === 'do' ? '1 do' : '1 leave']: d.acts?.[d.acts.lead],
                [d.acts?.lead === 'do' ? '2 leave' : '2 do']:
                  d.acts?.[d.acts.lead === 'do' ? 'leave' : 'do'],
              },
            ])
          ),
        },
      ])
    )
    if (process.env.UPDATE_DAY_ACTS === '1')
      writeFileSync(GOLDEN, `${JSON.stringify(now, null, 2)}\n`)
    expect(JSON.parse(JSON.stringify(now))).toEqual(JSON.parse(readFileSync(GOLDEN, 'utf8')))
  })

  it('the lead agrees with the mark, and the two rows never share a part of life', () => {
    each((c, d) => {
      const a = d.acts
      if (!a) {
        expect(c.b.birthTimeUnknown, `${c.b.birthDate} ${d.iso}`).toBe(true)
        return
      }
      const s = sideOf(d.k)
      if (s) expect(a.lead, `${d.iso} ${d.k}`).toBe(s)
      else {
        // A day without a mark opens with the thing to do, when it has one.
        expect(a.lead, d.iso).toBe(a.do ? 'do' : 'leave')
        // It says why only where the page promises more: its element is one that suits the reader.
        const { primary, secondary } = c.natal.evidence.yongsin
        const e = STEM_ELEMENT[c.facts.get(d.iso)!.pillar.stem]
        const suits = c.stable && (primary === e || secondary === e)
        if (!c.b.birthTimeUnknown) expect(!!a.mark, d.iso).toBe(suits)
        else if (a.mark) expect(suits, d.iso).toBe(true)
      }
      expect(a[a.lead], d.iso).not.toBeNull()
      if (a.do && a.leave) expect(a.do.topic, d.iso).not.toBe(a.leave.topic)
    })
  })

  it('a line comes back at most once in a hundred, and the best line stands on no other day', () => {
    for (const L of ['en', 'ko'] as const) {
      let all = 0
      let again = 0
      for (const c of cases) {
        const seen = new Set<string>()
        for (const d of c[L].days)
          for (const r of [d.acts?.do, d.acts?.leave]) {
            if (!r) continue
            all++
            if (seen.has(r.text)) again++
            seen.add(r.text)
          }
        const best = c[L].days.find((d) => d.k === 'best')
        if (best?.acts?.do) {
          const others = c[L].days
            .filter((d) => d !== best)
            .flatMap((d) => [d.acts?.do?.text, d.acts?.leave?.text])
          expect(others).not.toContain(best.acts.do.text)
        }
      }
      expect(all).toBeGreaterThan(1500)
      expect(again * 100, `${L}: ${again} of ${all}`).toBeLessThanOrEqual(all)
    }
  })

  it('same input, same text', async () => {
    const again = await build(A, '2027-01')
    expect(again.en.days.map((d) => d.acts)).toEqual(cases[0].en.days.map((d) => d.acts))
    expect(again.en.key).toEqual(cases[0].en.key)
  })

  it('every because is true for that day and that birthday, and points the way of its row', () => {
    const wrong: string[] = []
    let proven = 0
    for (const c of cases)
      for (const d of c.en.days) {
        const a = d.acts
        if (!a) continue
        const check = (s: string | null | undefined, side: 'do' | 'leave') => {
          if (!s) return
          const e = prove(s, side, c, d.iso)
          if (e) wrong.push(`${c.b.birthDate} ${d.iso} ${e}`)
          else proven++
        }
        check(a.do?.why, 'do')
        check(a.do?.short, 'do')
        check(a.leave?.why, 'leave')
        check(a.leave?.short, 'leave')
        check(a.mark, sideOf(d.k) ?? 'leave')
      }
    expect(wrong).toEqual([])
    expect(proven).toBeGreaterThan(3000)
  })

  it('every marked day says why, in one finished sentence that names the day', () => {
    let marked = 0
    each((c, d, L) => {
      if (!d.acts || !sideOf(d.k)) return
      marked++
      const { mark } = d.acts
      if (!mark) {
        expect(c.b.birthTimeUnknown, `${c.b.birthDate} ${d.iso}`).toBe(true)
        // Nothing sure to say about the mark: then each row brings its own reason.
        expect(actRows(d).every((r) => !!r.because)).toBe(true)
        return
      }
      expect(mark).toMatch(
        L === 'en'
          ? /^It’s an? [A-Z]\w+ [A-Z]\w+ day\. [A-Z0-9].+\.$/
          : /^[가-힣]+ [가-힣]+의 날이에요\. .+요\.$/
      )
    })
    expect(marked).toBeGreaterThan(600)
  })

  it('the fold knows every animal and helper the window names', () => {
    let named = 0
    each((c, d, L) => {
      if (!d.acts || L !== 'en') return
      const fold = foldReasons(d)
      expect(new Set(fold.map((r) => r.key)).size).toBe(fold.length)
      expect(d.acts.keys!.every((k, i) => fold[i].key === k)).toBe(true)
      const day = d.acts.name.split(' ')[1]
      const said = [d.acts.mark, ...actRows(d).map((r) => r.because)].join(' ')
      for (const [, sign] of said.matchAll(
        /(?:match for|opposite of|and|,) the ([A-Z]\w+)(?=, (?:your|a) | is your)/g
      )) {
        if (sign === day || !animalOf(sign)) continue
        named++
        expect(
          fold.some((r) => r.long.includes(sign)),
          `${c.b.birthDate} ${d.iso}: ${sign} in "${said}"`
        ).toBe(true)
      }
      if (/helper animal/.test(said)) expect(fold.some((r) => /Helper day/.test(r.long))).toBe(true)
    })
    expect(named).toBeGreaterThan(300)
  })

  it('nothing is said twice in one window, and hardly ever twice in one month', () => {
    for (const L of ['en', 'ko'] as const) {
      let all = 0
      let again = 0
      for (const c of cases) {
        const seen = new Set<string>()
        for (const d of c[L].days) {
          const head = d.acts?.mark?.replace(L === 'en' ? /^.+? day\. / : /^.+?이에요\. /, '')
          const said = [head, ...actRows(d).map((r) => r.because)].filter((s) => !!s) as string[]
          for (const [i, s] of said.entries()) {
            expect(
              said.some((t, j) => j !== i && t.includes(s)),
              `${d.iso} ${s}`
            ).toBe(false)
            all++
            if (seen.has(s)) again++
            seen.add(s)
          }
        }
      }
      expect(all).toBeGreaterThan(1500)
      expect(again * 20, `${L}: ${again} of ${all}`).toBeLessThanOrEqual(all)
    }
  })

  it('a line with a time of day never fights the best hours of that day', () => {
    const timed = (need: string) =>
      new Set(
        [DO_LINES, LEAVE_LINES, BEST_LINES]
          .flatMap((t) => rows(t))
          .filter((r) => r.slice(2).includes(need))
          .flatMap((r) => [r[0], r[1]])
      )
    const early = timed('early')
    const late = timed('late')
    each((_c, d) => {
      const span = longestSpan(d.hours)
      if (!span) return
      for (const r of actRows(d)) {
        if (span.from >= 15 * 60) expect(early.has(r.text), `${d.hours} ${r.text}`).toBe(false)
        if (span.to > span.from && span.to <= 17 * 60)
          expect(late.has(r.text), `${d.hours} ${r.text}`).toBe(false)
      }
    })
    // Every line that names a part of the day carries its tag.
    for (const [en, , ...needs] of [DO_LINES, BEST_LINES].flatMap((t) => rows(t))) {
      if (/\b(lunch|brunch|breakfast|morning)\b/i.test(en)) expect(needs, en).toContain('early')
      if (/\b(dinner|evening|dishes)\b/i.test(en)) expect(needs, en).toContain('late')
    }
  })

  it('the line under the month and the line under the birthday are counted, not claimed', () => {
    for (const c of cases) {
      const { who, under, signs } = c.en.key!
      const helps = [c.natal.evidence.yongsin.primary, c.natal.evidence.yongsin.secondary].filter(
        Boolean
      )
      if (who && !who.ask) expect(c.stable).toBe(true)
      if (who?.ask) expect(c.stable).toBe(false)
      const good = c.en.days.filter((d) => d.k === 'good' || d.k === 'best')
      const on = good.filter((d) =>
        helps.includes(STEM_ELEMENT[c.facts.get(d.iso)!.pillar.stem] as never)
      )
      if (under) {
        const n = under.match(/\d+/g)?.map(Number)
        if (/^Both/.test(under)) expect([on.length, good.length]).toEqual([2, 2])
        else if (/^All/.test(under)) expect([on.length, n]).toEqual([good.length, [good.length]])
        else expect(n).toEqual([on.length, good.length])
        // 'Most other Earth or Metal days have animals that clash': counted again.
        const rest = c.en.days.filter(
          (d) =>
            !good.includes(d) &&
            helps.includes(STEM_ELEMENT[c.facts.get(d.iso)!.pillar.stem] as never)
        )
        const clash = rest.filter((d) =>
          c.facts
            .get(d.iso)!
            .relations.some((r) =>
              ['지지충', '원진', '지지형', '지지해', '지지파'].includes(r.kind)
            )
        ).length
        if (/^(?:.+?\.) The other/.test(under)) expect(clash).toBe(rest.length)
        else if (/ Most other /.test(under)) expect(clash * 2).toBeGreaterThan(rest.length)
      }
      expect(signs.length).toBeLessThanOrEqual(c.b.birthTimeUnknown ? 3 : 4)
      if (c.b.birthTimeUnknown) expect(signs.some((s) => s.part === 'Projects')).toBe(false)
      expect(!!c.ko.key!.under).toBe(!!under)
      expect(!!c.ko.key!.who).toBe(!!who)
    }
  })

  it('weekends and days off never assume an office day', () => {
    const week = new Set(
      [DO_LINES, LEAVE_LINES, BEST_LINES].flatMap((t) =>
        Object.values(t).flatMap((x) => {
          const free = new Set(x.free.map((r) => r[0]))
          return x.week.map((r) => r[0]).filter((r) => !free.has(r))
        })
      )
    )
    const shut = new Set(
      rows(DO_LINES)
        .concat(rows(LEAVE_LINES))
        .filter((r) => r.slice(2).includes('open'))
        .map((r) => r[0])
    )
    for (const c of cases)
      for (const d of c.en.days)
        for (const r of [d.acts?.do, d.acts?.leave]) {
          if (!r) continue
          if (isFree(d.iso)) expect(week.has(r.text), `${d.iso} ${r.text}`).toBe(false)
          if (/(?:12-24|12-25|12-31|01-01|11-25)$/.test(d.iso))
            expect(shut.has(r.text), d.iso).toBe(false)
        }
  })

  it('birth time unknown: no project sign, no sign or balance that could change', () => {
    for (const c of cases.filter((x) => x.b.birthTimeUnknown))
      for (const d of c.en.days) {
        const said = [
          d.acts?.do?.why,
          d.acts?.do?.short,
          d.acts?.leave?.why,
          d.acts?.leave?.short,
          d.acts?.mark,
        ]
          .filter(Boolean)
          .join(' ')
        expect(said).not.toMatch(/project sign/)
        if (c.natal.pillarAlts.some((a) => a.pillar === 'day'))
          expect(said).not.toMatch(/close people/)
        if (!c.stable)
          expect(said).not.toMatch(
            /helps|balances|evens|suits? you|already, so|need more|works well|best elements/
          )
      }
  })

  it('under 19: school, never work', () => {
    let seen = 0
    each((c, d, L) => {
      if (ageOn(c.b.birthDate, d.iso) >= 19 || !d.acts) return
      seen++
      const said = [
        d.acts.do?.text,
        d.acts.do?.why,
        d.acts.leave?.text,
        d.acts.leave?.why,
        d.acts.mark,
      ].join(' ')
      expect(said.replace(/compare your work with/, '')).not.toMatch(
        L === 'en' ? /\bwork\b|\bboss\b|coworker|\bjob\b|laptop/i : /일터|업무|상사|동료|출근|회사/
      )
      expect(c[L].key!.signs.map((s) => s.part)).not.toContain(L === 'en' ? 'Work' : '일')
    })
    expect(seen).toBeGreaterThan(100)
  })

  it('every line keeps the rules of the page (EN and KO)', () => {
    const lines = [...rows(DO_LINES), ...rows(LEAVE_LINES), ...rows(BEST_LINES)]
    for (const [en, ko] of lines) {
      expect(honestyViolations(en), en).toEqual([])
      expect(en.length, en).toBeLessThanOrEqual(54)
      expect(ko, en).toMatch(/[가-힣]/)
      expect(en).not.toMatch(/today|tonight|tomorrow you|\bsign\b|helper animal|['"]/i)
      expect(ko).not.toMatch(/오늘|사주|자리|기운|흐름|에너지|하늘은|별은/)
    }
    each((c, d, L) => {
      for (const s of [d.acts?.do?.why, d.acts?.leave?.why, d.acts?.mark]) {
        if (!s) continue
        expect(s).not.toMatch(L === 'en' ? /today|tonight|energy|flow/i : /오늘|기운|흐름|에너지/)
        if (L === 'en') {
          expect(s).not.toMatch(/[㐀-鿿가-힣]/)
          expect(honestyViolations(s), s).toEqual([])
        }
      }
    })
  })
})
