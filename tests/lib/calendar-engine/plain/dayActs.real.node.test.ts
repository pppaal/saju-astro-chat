/**
 * "What to do, what to leave, and why" (dayActs) with the real engine, made-up people only.
 *
 *  - the January 2027 of one person is written down word for word (dayActs.golden.json);
 *  - 20 fixed births, two months each: the lead agrees with the mark, two rows never share a part of
 *    life and never argue, no line comes back within a month, the best day's line stands on no other day;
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
const { BEST_LINES, BEST_USE, DO_LINES, GOOD_LINES, LEAVE_LINES, NOT_TOGETHER, THEME_WHY, TITLES } =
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

const ALL_LINES = [DO_LINES, GOOD_LINES, LEAVE_LINES, BEST_LINES].flatMap((t) => rows(t))

/** 'birth-month' → the pillar, and the only words that may stand for it. */
const SIGN_OF: Readonly<Record<string, readonly [Pillar, readonly string[]]>> = {
  year: ['year', ['family']],
  month: ['month', ['work', 'school']],
  day: ['day', ['close people']],
  hour: ['time', ['your projects']],
}
/** What a good or a bad match may be said to do: only about the part of life of that sign. */
const ABOUT: Readonly<Record<string, RegExp>> = {
  family: /[Ff]amily/,
  work: /[Ww]ork/,
  school: /[Ss]chool|classmates/,
  'close people': /[Cc]lose|personally/,
  'your projects': /project|make something|ideas/,
}
/** What the page calls a tie between two animals, and the kinds it may stand for. */
const TIES: Readonly<Record<string, readonly ['do' | 'leave', readonly string[]]>> = {
  'an old partner of': ['do', ['지지육합']],
  'a good match for': ['do', ['반합', '지지삼합']],
  'the opposite of': ['leave', ['지지충']],
  'a bad match for': ['leave', ['원진']],
  'an awkward match for': ['leave', ['지지형', '지지해', '지지파']],
  'clashes with': ['leave', ['지지충', '원진', '지지형', '지지해', '지지파']],
}
const TIE =
  '(an old partner of|a good match for|the opposite of|a bad match for|an awkward match for)'
const SIGN = 'your birth-(year|month|day|hour)'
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
/** The circles of the five elements at their worst, written down a second time: [day, own] → the words. */
const BEATS: Record<string, readonly [own: string, does: string, work: string]> = {
  Metal: ['Wood', 'Metal cuts Wood', 'cutting Wood'],
  Wood: ['Earth', 'Wood breaks up Earth', 'breaking up Earth'],
  Earth: ['Water', 'Earth dams up Water', 'damming up Water'],
  Water: ['Fire', 'Water puts out Fire', 'putting out Fire'],
  Fire: ['Metal', 'Fire melts Metal', 'melting Metal'],
}
/** By the own element: what the day's one takes from it. */
const TAKES: Record<string, readonly [day: string, does: string]> = {
  Wood: ['Fire', 'Fire burns Wood'],
  Fire: ['Earth', 'Earth smothers Fire'],
  Earth: ['Metal', 'Metal is dug out of Earth'],
  Metal: ['Water', 'Water rusts Metal'],
  Water: ['Wood', 'Wood drinks up Water'],
}
const sideOf = (k: string) => (k === 'good' || k === 'best' ? 'do' : k === 'easy' ? 'leave' : null)
const HELPER = 'one of your two helper animals'
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
/** Birth time unknown: pillars that are another one for two hours of the birth date or more. */
const unsurePillars = (c: Case) =>
  c.natal.pillarAlts
    .filter((a) => {
      const [h, m] = a.switchHm.split(':').map(Number)
      return (a.altBefore ? h * 60 + m : 1440 - h * 60 - m) >= 120
    })
    .map((a) => a.pillar as Pillar)

/**
 * A second reader: takes the English sentences of a day apart and checks every piece against the facts. It
 * knows nothing of the picker; a sentence it does not understand is a mistake too.
 */
function reader(c: Case, iso: string) {
  const f = c.facts.get(iso)!
  const p = c.natal.pillars
  const X = ANIMAL[f.pillar.branch].en
  const e = STEM_ELEMENT[f.pillar.stem]
  const E = ELEMENT_WORD[e].en
  const own = STEM_ELEMENT[p.day[0]]
  const O = ELEMENT_WORD[own].en
  const { primary, secondary, avoid } = c.natal.evidence.yongsin
  const helps = [primary, secondary].filter(Boolean)
  const heavy = [...new Set(avoid)].filter((x) => !helps.includes(x))
  const parts = (['year', 'month', 'day', 'time'] as Pillar[]).flatMap((k) => {
    const x = p[k]
    return x ? [STEM_ELEMENT[x[0]], BRANCH_ELEMENT_KO[x[1]]] : []
  })
  const has = (x: string) => parts.filter((y) => y === x).length
  const here = c.en.days.find((d) => d.iso === iso)!
  const others = c.en.days.filter((d) => d !== here)
  const unsure = unsurePillars(c)
  const unsureOwn = c.natal.pillarAlts.some(
    (a) =>
      a.pillar === 'day' &&
      unsure.includes('day') &&
      STEM_ELEMENT[a.alt[0]] !== STEM_ELEMENT[p.day[0]]
  )
  const month =
    'January February March April May June July August September October November December'
      .split(' ')
      .at(Number(iso.slice(5, 7)) - 1)!
  const row = (key: string) => here.ev!.groups.find((g) => g.key === key)

  /** A pair that adds up to an element the chart has no room for. It is never praised. */
  const madeOf = (x: string, y: string) => Object.keys(MADE).find((m) => MADE[m].test(pairOf(x, y)))
  const costs = (x: string, y: string) => {
    const made = madeOf(x, y)
    return !!made && avoid.includes(elementOf(made) as never)
  }
  type Read = { side: 'do' | 'leave'; size: number; bad?: string }
  const no = (bad: string): Read => ({ side: 'do', size: 0, bad })

  const signs = (names: readonly string[], animal: string, words?: string): string | null => {
    for (const of of names) {
      const [pillar, ok] = SIGN_OF[of]
      if (unsure.includes(pillar)) return `unsure pillar ${of}`
      if (p[pillar]?.[1] !== animalOf(animal)) return `wrong sign ${of} ${animal}`
      const minor = ageOn(c.b.birthDate, iso) < 19
      const part = pillar === 'month' ? (minor ? 'school' : 'work') : ok[0]
      if (words !== undefined && !words.split(/, | and /).includes(part))
        return `wrong part ${words}`
    }
    return words !== undefined && words.split(/, | and /).length !== names.length
      ? `wrong parts ${words}`
      : null
  }
  /** Every pillar with this animal ('your two Horses'). */
  const twins = (animal: string) =>
    Object.keys(SIGN_OF).filter((of) => {
      const b = p[SIGN_OF[of][0]]?.[1]
      return b && b === animalOf(animal) && !unsure.includes(SIGN_OF[of][0])
    })
  const tie = (words: string, of: string, y: string): Read => {
    const [side, kinds] = TIES[words]
    const at = SIGN_OF[of][0]
    const found = f.relations.filter((r) => r.natalPillar === at).map((r) => r.kind)
    if (!found.some((k) => kinds.includes(k)))
      return no(`wrong tie: ${words} ${y} (${found.join()})`)
    if (side === 'do' && costs(X, y)) return no(`costly pair praised: ${X} ${y}`)
    // Partners that also rub against each other keep one word all month.
    const partner = found.some((k) => ['지지육합', '반합', '지지삼합'].includes(k)) && !costs(X, y)
    if (side === 'leave' && partner) return no(`a partner blamed: ${X} ${y}`)
    const g = row(`rel:${f.pillar.branch}|${at}|b`)
    return { side, size: g ? Math.max(g.lift, g.pull) : 0 }
  }
  const add = (a: Read, b: Read): Read =>
    a.bad || b.bad
      ? no((a.bad ?? b.bad)!)
      : a.side !== b.side
        ? no('two sides in one breath')
        : { side: a.side, size: a.size + b.size }

  const stem = () => {
    const g = row('stem')
    return g ? Math.max(g.lift, g.pull) : 0
  }
  const good = (sure: boolean): Read =>
    c.stable && helps.includes(e) && sure ? { side: 'do', size: stem() } : no(`does not suit: ${E}`)
  const hard = (sure: boolean): Read =>
    !helps.includes(e) && sure ? { side: 'leave', size: stem() } : no(`not hard: ${E}`)
  const mine = () => !unsureOwn

  /** One fact at the start of the text. `named`: the sentence has named the animal already ('it’s …'). */
  const PARTS = '(?: \\(([\\w ,]+)\\))?'
  const fact = (t: string): [Read, string] | null => {
    const A = `(?:the (\\w+) (?:is )?|it’s |it (?=clashes)|the (\\w+), (?:which )?)`
    const at = (re: string) => new RegExp(`^${re}`).exec(t)
    let m = at(`${A}${HELPER}`)
    if (m)
      return [
        CHEONEUL_GWIIN_MAP[p.day[0]].includes(f.pillar.branch) && (!m[1] || m[1] === X)
          ? { side: 'do', size: row('marker:천을귀인')?.lift ?? 0 }
          : no(`wrong helper ${m[1]}`),
        t.slice(m[0].length),
      ]
    m = at(
      `the (\\w+) and ${SIGN} (\\w+)${PARTS} are partners, but together they stand for (\\w+), and you have enough of that`
    )
    if (m) {
      const made = elementOf(m[5])!
      const ok =
        m[1] === X &&
        madeOf(m[1], m[3]) === m[5] &&
        c.stable &&
        has(made) > 0 &&
        heavy.includes(made as never)
      const bad = signs([m[2]], m[3], m[4])
      return [
        bad ? no(bad) : ok ? { side: 'leave', size: 0 } : no(`wrong pair: ${m[0]}`),
        t.slice(m[0].length),
      ]
    }
    m = at(
      `${A}clashes with (?:other (\\w+?)(?:s|en), like your (two|three|birth-\\w+ one)|your (two|three|birth-\\w+) (\\w+?)(?:s|en)?)${PARTS}(?![\\w])`
    )
    if (m) {
      const which = m[4] ?? m[5]
      const animal = m[3] ?? m[6]
      const one = /^birth-(\w+)/.exec(which)?.[1]
      const names = one ? [one] : twins(animal)
      const bad =
        animal !== X || (m[1] ?? m[2] ?? X) !== X
          ? `wrong twin ${animal}`
          : names.length !== { two: 2, three: 3 }[which] && !one
            ? `wrong number ${which}`
            : signs(names, animal, m[7])
      return [
        bad ? no(bad) : names.map((of) => tie('clashes with', of, animal)).reduce(add),
        t.slice(m[0].length),
      ]
    }
    m = at(`${A}${TIE} your (birth-\\w+|two|three) (\\w+)${PARTS}`)
    if (m) {
      const one = /^birth-(\w+)/.exec(m[4])?.[1]
      const animal = one ? m[5] : m[5].replace(/(?:s|en)$/, '')
      const names = one ? [one] : twins(animal)
      const bad =
        (m[1] ?? m[2] ?? X) !== X
          ? `wrong animal ${m[1]}`
          : !one && names.length !== { two: 2, three: 3 }[m[4]]
            ? `wrong number ${m[4]}`
            : signs(names, animal, m[6])
      let read = bad ? no(bad) : names.map((of) => tie(m![3], of, animal)).reduce(add)
      let rest = t.slice(m[0].length)
      // A second sign in the same breath.
      const m2 = new RegExp(`^ and (?:${TIE} )?${SIGN} (\\w+) \\(([\\w ]+)\\)`).exec(rest)
      if (m2 && m[6] && !read.bad) {
        const bad2 = signs([m2[2]], m2[3], m2[4])
        const more = bad2 ? no(bad2) : tie(m2[1] ?? m[3], m2[2], m2[3])
        read = more.bad ? more : more.side !== read.side ? no('two sides') : read
        rest = rest.slice(m2[0].length)
      }
      return [read, rest]
    }
    // Elements.
    const G: Array<[string, () => Read]> = [
      [`${E} suits you best of all`, () => good(primary === e)],
      [`${E} is the element you need most`, () => good(primary === e)],
      [`no element is better for you than ${E}`, () => good(primary === e)],
      [`${E} suits you well`, () => good(primary !== e)],
      [`${E} is one of your two best elements`, () => good(primary !== e)],
      [`${E} is good for you`, () => good(primary !== e)],
      [`${BEATS[E][1]}, your element`, () => hard(mine() && BEATS[E][0] === O)],
      [
        `${BEATS[O][2]} is hard work for ${O}, your element`,
        () => hard(mine() && BEATS[O][0] === E),
      ],
      [`${TAKES[O][1]}, your element`, () => hard(mine() && TAKES[O][0] === E)],
      [
        `${E} is usually hard on ${O}, your element`,
        () => hard(mine() && (BEATS[E][0] === O || BEATS[O][0] === E || TAKES[O][0] === E)),
      ],
      [
        `${has(e)} of the ${parts.length} parts of your birth chart are ${E} already`,
        () => hard(c.stable && has(e) >= 3 && heavy.includes(e)),
      ],
      [
        `you’re ${E} yourself and don’t need more of it`,
        () => hard(c.stable && mine() && E === O && avoid.includes(e)),
      ],
      [`${E} is one of the elements you need least`, () => hard(c.stable && avoid.includes(e))],
      [`${E} isn’t one of your best elements`, () => hard(c.stable)],
    ]
    for (const [words, read] of G) if (t.startsWith(words)) return [read(), t.slice(words.length)]
    return null
  }
  /** 'A' · 'A, and B' · 'A, but B', with nothing left over. */
  const facts = (text: string): { reads: Read[]; joins: string[] } | string => {
    let t = low(text)
    if (/^(?:wood|fire|earth|metal|water) /.test(t)) t = text
    const reads: Read[] = []
    const joins: string[] = []
    for (;;) {
      const x = fact(t)
      if (!x) return `not understood: ${t}`
      if (x[0].bad) return x[0].bad
      reads.push(x[0])
      if (!x[1]) return { reads, joins }
      const j = /^, (and|but) (?!that counts)/.exec(x[1])
      if (!j) return `not understood after a fact: ${x[1]}`
      joins.push(j[1])
      t = x[1].slice(j[0].length)
    }
  }

  const theme = (topic: string, side: 'do' | 'leave') =>
    Object.values(THEME_WHY[topic as keyof typeof THEME_WHY][side]).map((w) => w[0])

  /** The reason under a line. null: true. */
  const row_ = (sentence: string, side: 'do' | 'leave'): string | null => {
    const intro = `It’s ${an(E)} ${X} day.`
    if (sentence === intro) return unsureOwn ? null : `no reason: ${sentence}`
    const s = sentence.startsWith(`${intro} `) ? sentence.slice(intro.length + 1) : sentence
    // What the day's element means for somebody born on a day of another one.
    const means = theme(TOPIC[f.tenGod], side).find((w) => s.startsWith(w))
    if (means) {
      const cause = s.slice(means.length)
      const ways = [
        E === O
          ? `: it’s ${an(E)} day, and you’re ${E} too.`
          : `: it’s ${an(E)} day, and you’re ${O}.`,
        E === O ? ` when the day and you are both ${E}.` : ` when the day is ${E} and you’re ${O}.`,
        ` on ${an(E)} day.`,
      ]
      return ways.includes(cause) && mine() ? null : `wrong cause: ${sentence}`
    }
    const m = /^([^:]+): (?:it’s an? (\w+) day, |)(.+)\.$/.exec(s)
    if (m) {
      const [, what, animal, because] = m
      if (animal && animal !== X) return `wrong day: ${sentence}`
      const x = fact(
        animal
          ? because.startsWith('which')
            ? `it ${because.slice(6)}`
            : `it’s ${because}`
          : because
      )
      if (!x || x[1]) return `not understood: ${sentence}`
      if (x[0].bad) return x[0].bad
      if (x[0].side !== side) return `wrong way: ${sentence}`
      if (because.includes(HELPER)) return /help|yes|ask/.test(what) ? null : `not about help: ${s}`
      const of = new RegExp(`${SIGN}`).exec(because)![1]
      const minor = ageOn(c.b.birthDate, iso) < 19
      const part = of === 'month' ? (minor ? 'school' : 'work') : SIGN_OF[of][1][0]
      if (!ABOUT[part].test(what)) return `another part of life: ${sentence}`
      const kind = /patience|easy to/.test(what) ? 'leave' : 'do'
      return kind === side ? null : `says the opposite: ${sentence}`
    }
    const all = facts(s.replace(/\.$/, ''))
    if (typeof all === 'string') return all
    return all.reads.every((r) => r.side === side) ? null : `wrong way: ${sentence}`
  }

  /** The sentence that compares the best day with the next one. */
  const close = (s: string): string | null => {
    const top = others.reduce((a, b) => (b.score > a.score ? b : a))
    const ahead = here.score - top.score
    const next = `${new Date(`${top.iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })} the ${top.d}`
    const sum = (d: typeof here, k: 'lift' | 'pull') => d.ev!.groups.reduce((n, g) => n + g[k], 0)
    if (here.k !== 'best') return `not the best day: ${s}`
    if (s === `No other day in ${month} has both.`) {
      const mark = here.acts!.mark!
      const helper = mark.includes(HELPER)
      const two = c.en.days.filter((d) => {
        const x = c.facts.get(d.iso)!
        if (!helps.includes(STEM_ELEMENT[x.pillar.stem] as never)) return false
        return helper
          ? CHEONEUL_GWIIN_MAP[p.day[0]].includes(x.pillar.branch)
          : (['year', 'month', 'day', 'time'] as Pillar[]).some(
              (k) =>
                p[k] &&
                !unsure.includes(k) &&
                !costs(ANIMAL[x.pillar.branch].en, ANIMAL[p[k]![1]].en) &&
                x.relations.some(
                  (r) => r.natalPillar === k && ['지지육합', '반합', '지지삼합'].includes(r.kind)
                )
            )
      })
      return two.length === 1 && two[0].iso === iso ? null : `not the only one: ${s}`
    }
    if (s === `No other day in ${month} comes close.`) return ahead > 10 ? null : `close: ${s}`
    const m = /^(\w+ the \d+)(?:st|nd|rd|th) (.+)$/.exec(s)
    if (!m) return `not understood: ${s}`
    // Two days can share the second place.
    const ties = others.filter((d) => d.score === top.score).length > 1
    if (m[1] !== next && !ties) return `not the next one: ${s}`
    if (m[2] === 'is almost as good.') return ahead <= 3 ? null : `not that close: ${s}`
    if (ahead <= 3) return `closer than that: ${s}`
    if (m[2] === 'comes second, but more speaks against it.')
      return ties || sum(top, 'pull') > sum(here, 'pull') ? null : `not true: ${s}`
    if (m[2] === 'comes second, but more speaks for this one.')
      return ties || sum(here, 'lift') > sum(top, 'lift') ? null : `not true: ${s}`
    return m[2] === 'comes second.' ? null : `not understood: ${s}`
  }

  /** The "Why:" of the window. */
  const mark = (sentence: string): string | null => {
    const intro = `It’s ${an(E)} ${X} day. `
    if (!sentence.startsWith(intro)) return `wrong day: ${sentence}`
    let s = sentence.slice(intro.length)
    const side = sideOf(here.k)
    const tail =
      / (?:No other day in \w+ (?:has both|comes close)|\w+day the \d+\w\w (?:is almost as good|comes second(?:, but more speaks (?:against it|for this one))?))\.$/.exec(
        s
      )
    if (here.k === 'best' && !tail) return `does not compare: ${sentence}`
    if (tail) {
      const bad = close(tail[0].trim())
      if (bad) return bad
      s = s.slice(0, tail.index)
    }
    const points = (r: Read, want = side) => (r.side === want ? null : `points the other way: ${s}`)
    if (/birth time/.test(s)) return unsureOwn ? null : `birth time is no question: ${s}`

    // This kind of the element makes a pair with the reader's own one.
    const kind = new RegExp(
      `^(${E} is usually hard on you, but there are two kinds, and this one|There are two kinds of ${E}, and this one) pairs up with your ${O}\\.(?: (.+)\\.)?$`
    ).exec(s)
    if (kind) {
      const pair = f.relations.some((r) => r.kind === '천간합' && r.natalPillar === 'day')
      if (!pair || side !== 'do' || !mine()) return `wrong pair: ${s}`
      if (/usually hard/.test(kind[1]) !== (c.stable && avoid.includes(e)))
        return `hard or not: ${s}`
      if (!kind[2]) return null
      const more = facts(kind[2])
      return typeof more === 'string' ? more : points(more.reads[0])
    }
    // Two reasons that pull in two directions, and the one that counts for more.
    const heavier = /^(.+)\. That counts for more than (.+)\.$/.exec(s)
    if (heavier) {
      const [a, b] = [facts(heavier[1]), facts(heavier[2])]
      if (typeof a === 'string') return a
      if (typeof b === 'string') return b
      const [x, y] = [a.reads[0], b.reads[0]]
      return points(x) ?? (x.side !== y.side && x.size >= y.size ? null : `not more: ${s}`)
    }
    const last = /^(.+), and that counts for more\.$/.exec(s)
    if (last) {
      const a = facts(last[1])
      if (typeof a === 'string') return a
      const [x, y] = a.reads
      return a.joins[0] === 'but' && x.side !== y.side && y.size > x.size
        ? points(y)
        : `not more: ${s}`
    }
    // A day without a mark.
    const even = /^It evens out: (.+)\.$/.exec(s)
    if (even) {
      const a = facts(even[1])
      if (typeof a === 'string') return a
      return !side &&
        a.reads[0].side === 'do' &&
        a.reads[1]?.side === 'leave' &&
        a.joins[0] === 'but'
        ? null
        : `does not even out: ${s}`
    }
    const alone =
      /^(.+), but (?:not much else speaks (for|against) the day|that alone doesn’t (earn a sun|bring a cloud))\.$/.exec(
        s
      )
    if (alone) {
      const a = facts(alone[1])
      if (typeof a === 'string') return a
      const want = alone[2] === 'for' || alone[3] === 'earn a sun' ? 'do' : 'leave'
      return side || a.reads.length > 1
        ? `not a day without a mark: ${s}`
        : points(a.reads[0], want)
    }
    // Only small things: never on the wrong side.
    const small = /^(?:(.+), but several|No single big reason: several) small .+$/.exec(s)
    if (small) {
      if (/against/.test(s) !== (side === 'leave')) return `wrong side: ${s}`
      const a = small[1] ? facts(small[1]) : null
      return typeof a === 'string' ? a : a && a.reads[0].side === side ? `no but: ${s}` : null
    }
    // What the element means, when it alone moved the day.
    if (Object.values(theme(TOPIC[f.tenGod], side ?? 'do')).some((w) => s.startsWith(w)))
      return row_(s, side ?? 'do')
    const a = facts(s.replace(/\.$/, ''))
    if (typeof a === 'string') return a
    const [x, y] = a.reads
    if (a.joins[0] === 'but') return x.side !== y.side ? points(y) : `no but: ${s}`
    return points(x) ?? (y ? points(y) : null)
  }
  return { row: row_, mark }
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
  it('one person, January 2027, word for word (EN and KO)', () => {
    const c = cases[0]
    const now = Object.fromEntries(
      (['en', 'ko'] as const).map((L) => [
        L,
        {
          who: c[L].key?.who?.text,
          west: c[L].key?.west,
          days: Object.fromEntries(
            c[L].days.map((d) => [
              d.iso,
              {
                k: d.k,
                ...(d.acts?.title ? { title: d.acts.title } : {}),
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

  it('the lead agrees with the mark, and the two rows never share a part of life or argue', () => {
    each((c, d, L) => {
      const a = d.acts!
      const at = `${c.b.birthDate} ${d.iso}`
      // Every day has its lines, whatever the birth time could change.
      expect(a, at).toBeTruthy()
      // A day without a mark opens with the thing to do, when it has one.
      expect(a.lead, `${at} ${d.k}`).toBe(sideOf(d.k) ?? (a.do ? 'do' : 'leave'))
      expect(a[a.lead], at).not.toBeNull()
      if (!a.do || !a.leave) return
      expect(a.do.topic, at).not.toBe(a.leave.topic)
      if (L === 'en') {
        expect(NOT_TOGETHER[a.leave.text] ?? [], at).not.toContain(a.do.text)
        expect(NOT_TOGETHER[a.do.text] ?? [], at).not.toContain(a.leave.text)
      }
    })
  })

  it('no line comes back within a month', () => {
    for (const L of ['en', 'ko'] as const) {
      let all = 0
      for (const c of cases) {
        const said = c[L].days.flatMap((d) =>
          [d.acts?.do, d.acts?.leave].flatMap((r) => r?.text ?? [])
        )
        const again = said.filter((t, i) => said.indexOf(t) !== i)
        expect(again, `${L} ${c.b.birthDate} ${c.ym}`).toEqual([])
        all += said.length
      }
      expect(all).toBeGreaterThan(2000)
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
        const a = d.acts!
        const read = reader(c, d.iso)
        const check = (s: string | null | undefined, side: 'do' | 'leave') => {
          if (!s) return
          const e = read.row(s, side)
          if (e) wrong.push(`${c.b.birthDate} ${d.iso} ${e}`)
          else proven++
        }
        check(a.do?.why, 'do')
        check(a.do?.short, 'do')
        check(a.leave?.why, 'leave')
        check(a.leave?.short, 'leave')
        const e = a.mark && read.mark(a.mark)
        if (e) wrong.push(`${c.b.birthDate} ${d.iso} ${d.k} ${e}`)
        else if (a.mark) proven++
      }
    expect(wrong, wrong.join('\n')).toEqual([])
    expect(proven).toBeGreaterThan(3000)
  })

  it('every marked day says why, in sentences that name the day', () => {
    let marked = 0
    each((c, d, L) => {
      if (!sideOf(d.k)) return
      marked++
      const { mark } = d.acts!
      if (!mark) {
        // Nothing big to name: then the line itself brings the reason of the day's element.
        expect(actRows(d)[0].because, `${c.b.birthDate} ${d.iso}`).toBeTruthy()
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

  it('the fold shows every reason once, first the ones the window has named', () => {
    each((_c, d) => {
      const fold = foldReasons(d).map((r) => r.key)
      expect(new Set(fold).size, d.iso).toBe(fold.length)
      const named = d.acts!.keys!.filter((k) => d.ev!.groups.some((g) => g.key === k))
      expect(fold.slice(0, named.length), d.iso).toEqual(named)
    })
  })

  it('one pair of animals has one word in a whole month', () => {
    for (const c of cases) {
      const word = new Map<string, string>()
      for (const d of c.en.days)
        for (const s of [d.acts!.mark, d.acts!.do?.why, d.acts!.leave?.why])
          for (const [, tie, of] of (s ?? '').matchAll(new RegExp(`${TIE} ${SIGN} \\w+`, 'g'))) {
            const pair = `${c.facts.get(d.iso)!.pillar.branch} ${of}`
            expect(word.get(pair) ?? tie, `${c.b.birthDate} ${d.iso} ${s}`).toBe(tie)
            word.set(pair, tie)
          }
    }
  })

  it('Korean says the same facts: same side, same reasons, a title on the same days', () => {
    for (const c of cases)
      for (const [i, d] of c.en.days.entries()) {
        const k = c.ko.days[i].acts!
        // The lines can part ways on a holiday that only one of the two countries has.
        const facts = (a: typeof k) => [a.lead, !!a.mark, !!a.title]
        expect(facts(k), d.iso).toEqual(facts(d.acts!))
        // And the "Why:" names the same animals of the birth chart.
        const mine = (s: string | null, L: Lang) =>
          c[L].key!.signs.filter((x) => (s ?? '').replace(/birth-/g, 'birth ').includes(x.from))
            .length
        expect(mine(k.mark, 'ko'), `${c.b.birthDate} ${k.mark}`).toBe(mine(d.acts!.mark, 'en'))
      }
  })

  it('a day without a mark is named after its first row, a marked day keeps its mark', () => {
    const names = new Set<string>()
    each((_c, d, L) => {
      if (!d.acts) return
      const open = !sideOf(d.k) && d.acts.lead === 'do'
      expect(!!d.acts.title, d.iso).toBe(open)
      if (!d.acts.title) return
      if (L === 'en') names.add(d.acts.title)
      expect(d.acts.title).toMatch(L === 'en' ? /^A day (?:for|to) .+[^.]$/ : /날$/)
      const all = Object.values(TITLES).flatMap((t) => [t.week, t.free])
      expect(all.some((t) => t[L === 'en' ? 0 : 1] === d.acts!.title)).toBe(true)
    })
    expect(names.size).toBeGreaterThan(8)
  })

  it('the best day says how it compares with the next one, and the reason is its own', () => {
    let best = 0
    for (const c of cases)
      for (const d of c.en.days) {
        if (d.k !== 'best') continue
        best++
        const reason = (x: typeof d) => x.acts?.mark?.replace(/^.+? day\. /, '')
        expect(reason(d), `${c.b.birthDate} ${d.iso}`).toMatch(
          / (?:No other day in \w+ (?:has both|comes close)|\w+day the \d+\w\w (?:is almost as good|comes second)[^.]*)\.$/
        )
        expect(c.en.days.filter((x) => x !== d).map(reason)).not.toContain(reason(d))
      }
    expect(best).toBeGreaterThan(20)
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
        [DO_LINES, GOOD_LINES, LEAVE_LINES, BEST_LINES]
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
    for (const [en, , ...needs] of [DO_LINES, GOOD_LINES, BEST_LINES].flatMap((t) => rows(t))) {
      if (/\b(lunch|brunch|breakfast|morning)\b/i.test(en)) expect(needs, en).toContain('early')
      if (/\b(dinner|evening|dishes)\b/i.test(en)) expect(needs, en).toContain('late')
    }
  })

  it('the line under the birthday is counted, not claimed', () => {
    for (const c of cases) {
      const { who, signs } = c.en.key!
      if (who) expect(!who.ask, c.b.birthDate).toBe(c.stable)
      expect(signs.length).toBeLessThanOrEqual(c.b.birthTimeUnknown ? 3 : 4)
      if (c.b.birthTimeUnknown) expect(signs.some((s) => s.part === 'Projects')).toBe(false)
      expect(!!c.ko.key!.who).toBe(!!who)
    }
  })

  it('weekends and days off never assume an office day', () => {
    const week = new Set(
      [DO_LINES, GOOD_LINES, LEAVE_LINES, BEST_LINES].flatMap((t) =>
        Object.values(t).flatMap((x) => {
          const free = new Set(x.free.map((r) => r[0]))
          return x.week.map((r) => r[0]).filter((r) => !free.has(r))
        })
      )
    )
    const shut = new Set(
      rows(DO_LINES)
        .concat(rows(GOOD_LINES), rows(LEAVE_LINES))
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
        expect(said).not.toMatch(/your projects/)
        if (unsurePillars(c).includes('day')) expect(said).not.toMatch(/close people/)
        if (!c.stable)
          expect(said).not.toMatch(
            /suits? you|is good for you|better for you|the elements? you need|your two best|already|don’t need/
          )
      }
  })

  it('birth time unknown: the last hour of the date does not take the reasons away', () => {
    // A saju day turns shortly before midnight, so nearly every birth date holds an hour of the next one.
    // That is said once, under the four signs, and the reading of the other 23 hours stays.
    let turned = 0
    for (const c of cases.filter((x) => x.b.birthTimeUnknown)) {
      const alt = c.natal.pillarAlts.find((a) => a.pillar === 'day')
      const late = !!alt && !unsurePillars(c).includes('day')
      if (late) {
        turned++
        expect(c.en.key!.signs.some((s) => s.from === 'birth day')).toBe(true)
      }
      expect(!!c.en.key!.turn).toBe(!!alt)
      if (alt) {
        expect(c.en.key!.turn).toMatch(
          /^Born (?:after|before) \d+:\d\d (?:am|pm)\? Add your birth time: .+\.$/
        )
        expect(c.ko.key!.turn).toMatch(/태어났다면 .+요\.$/)
      }
    }
    expect(turned).toBeGreaterThan(0)
    // With a birth time there is nothing to add.
    for (const c of cases.filter((x) => !x.b.birthTimeUnknown))
      expect(c.en.key!.turn).toBeUndefined()
  })

  it('born near the start of a year: the page says why the birth-year animal is another one', () => {
    // January 1, early February (saju) and the Lunar New Year are three starts of a year.
    let told = 0
    for (const c of cases) {
      const year = c.en.key!.signs.find((s) => s.from === 'birth year')
      const branches = Object.keys(ANIMAL)
      const calendar = ANIMAL[branches[(Number(c.b.birthDate.slice(0, 4)) + 8) % 12]].en
      const other = [calendar, lunarYearAnimal(c.b.birthDate)].find((a) => a && a !== year?.animal)
      if (!year || !other) {
        expect(c.en.key!.year).toBeUndefined()
        continue
      }
      told++
      expect(c.en.key!.year).toBe(
        `In Korean astrology a year starts in early February, so your birth-year animal is the ${year.animal}, not the ${other}.`
      )
      expect(c.ko.key!.year).toMatch(
        /^사주에서는 2월 초에 해가 바뀌어서, .+(?:이|가) 아니라 [가-힣]+(?:이에요|예요)\.$/
      )
      expect(Number(c.b.birthDate.slice(5, 7))).toBeLessThan(3)
    }
    expect(told).toBeGreaterThan(0)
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
      expect(
        said.replace(/is hard work for [A-Z]|[Ww]ork with (?:your hands|classmates)/g, '')
      ).not.toMatch(
        L === 'en' ? /\bwork\b|\bboss\b|coworker|\bjob\b|laptop/i : /일터|업무|상사|동료|출근|회사/
      )
      expect(c[L].key!.signs.map((s) => s.part)).not.toContain(L === 'en' ? 'Work' : '일')
    })
    expect(seen).toBeGreaterThan(100)
  })

  it('they, them and their stand for somebody the same line has named', () => {
    const NAMED =
      /\b(?:somebody|someone|person|friend|coworker|relative|parent|neighbor|roommate|partner|brother|sister|cousin|child|kid|teacher|boss|classmate|couple|people)\b/i
    for (const [en] of ALL_LINES) {
      const at = en.search(/\b(?:they|them|their|theirs)\b/i)
      if (at >= 0) expect(en.slice(0, at), en).toMatch(NAMED)
    }
  })

  it('names the elements of the hours it shows, and only elements that suit the reader', () => {
    let shown = 0
    each((c, d, L) => {
      if (d.hours) expect(d.hoursOf, d.iso).toHaveLength(d.hours.split(/ and |, /).length)
      else expect(d.hoursOf, d.iso).toBeUndefined()
      const bad = c.natal.evidence.yongsin.avoid.map(
        (e) => ELEMENT_WORD[e as keyof typeof ELEMENT_WORD][L]
      )
      for (const of of d.hoursOf ?? []) {
        shown++
        expect(of.length, d.iso).toBeGreaterThan(0)
        expect(new Set(of).size).toBe(of.length)
        expect(of.filter((e) => bad.includes(e))).toEqual([])
      }
    })
    expect(shown).toBeGreaterThan(50)
  })

  it('a line to leave is a don’t in both languages', () => {
    // The sign in front of it stands for a don't, so nothing to do may stand there.
    for (const [en, ko] of rows(LEAVE_LINES)) {
      expect(en).toMatch(/^Don’t /)
      expect(ko, en).toMatch(/지는? (?:마세요|말고)/)
    }
    for (const [en] of [...rows(DO_LINES), ...rows(GOOD_LINES), ...rows(BEST_LINES)])
      expect(en).not.toMatch(/^Don’t /)
  })

  it('lines that must not meet are lines of the tables', () => {
    const all = new Set(ALL_LINES.map((r) => r[0]))
    for (const [a, others] of Object.entries(NOT_TOGETHER))
      for (const x of [a, ...others]) expect(all.has(x), x).toBe(true)
  })

  it('the sender’s sentence reads on from "is my day to"', () => {
    for (const [en, ko] of Object.values(BEST_USE)) {
      expect(en).toMatch(/^[a-z].+[^.]$/)
      expect(ko).toMatch(/는$/)
      expect(honestyViolations(en), en).toEqual([])
    }
  })

  it('every line keeps the rules of the page (EN and KO)', () => {
    for (const [en, ko] of ALL_LINES) {
      expect(honestyViolations(en), en).toEqual([])
      expect(en.length, en).toBeLessThanOrEqual(54)
      expect(ko, en).toMatch(/[가-힣]/)
      expect(en).not.toMatch(/today|tonight|tomorrow you|\bsign\b|helper animal|['"]/i)
      expect(ko).not.toMatch(/오늘|사주|자리|기운|흐름|에너지|하늘은|별은/)
    }
    each((_c, d, L) => {
      for (const s of [d.acts?.do?.why, d.acts?.leave?.why, d.acts?.mark]) {
        if (!s) continue
        // The page says 'Korean astrology'; 'saju' is explained further down, so no reason uses it.
        expect(s).not.toMatch(
          L === 'en' ? /today|tonight|energy|flow|saju/i : /오늘|기운|흐름|에너지/
        )
        if (L === 'en') {
          expect(s).not.toMatch(/[㐀-鿿가-힣]/)
          expect(honestyViolations(s), s).toEqual([])
        }
      }
    })
  })
})
