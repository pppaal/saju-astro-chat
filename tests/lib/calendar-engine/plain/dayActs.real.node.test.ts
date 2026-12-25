/**
 * "What to do, what to leave, and why" (dayActs) with the real engine, made-up people only.
 *
 *  - the January 2027 of one person is written down word for word (dayActs.golden.json);
 *  - 20 fixed births, two months each: the lead agrees with the mark, two rows never share a kind of
 *    thing and never argue, no line comes back within a month;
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
const { LINES } = await import('@/lib/calendar-engine/plain/dayActLines')
const { NOT_TOGETHER, THEME_WHY } = await import('@/lib/calendar-engine/plain/dayActWords')
const { lunarYearAnimal } = await import('@/lib/calendar-engine/plain/lunarYearAnimal')
const { longestSpan } = await import('@/lib/calendar-engine/plain/hourSpan')
const { actRows, foldReasons, westReason } = await import('@/lib/calendar-engine/plain/dayAnswer')
const { BRANCH_ELEMENT_KO, CHEONEUL_GWIIN_MAP } = await import('@/lib/saju/constants')

type PlainMonth = ReturnType<typeof plainMonthFromAssembled>
type Lang = 'en' | 'ko'
type Pillar = 'year' | 'month' | 'day' | 'time'
type Row = readonly [string, string, ...string[]]
type Acts = NonNullable<PlainMonth['days'][number]['acts']>

const NOW = new Date('2026-12-24T18:00:00Z')
const GOLDEN = join(__dirname, 'dayActs.golden.json')

const ZONES = [
  [41.8781, -87.6298, 'America/Chicago'],
  [34.0522, -118.2437, 'America/Los_Angeles'],
  [40.7128, -74.006, 'America/New_York'],
  [39.7392, -104.9903, 'America/Denver'],
  [39.9526, -75.1652, 'America/New_York'],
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
/** Two more made-up people whose January 2027 was read line by line. */
const ELENA = birth('1995-06-17', '02:20', 3, 'female')
const MARCUS = birth('1979-09-30', '12:00', 4, 'male', true)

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
type LineSet = 'do' | 'good' | 'best' | 'leave'
/** The lines of these sets, of every kind. `part`: only those of office days, or only those of days off. */
const rows = (sets: readonly LineSet[], part?: 'week' | 'free'): readonly Row[] =>
  Object.values(LINES).flatMap((kind) =>
    sets.flatMap((set) =>
      (part ? [part] : (['both', 'week', 'free'] as const)).flatMap(
        (p) => (kind[set]?.[p] ?? []) as readonly Row[]
      )
    )
  )
const TO_DO = ['do', 'good', 'best'] as const
const ALL_LINES = rows([...TO_DO, 'leave'])

/** 'birth-month' → the pillar and the part of life it stands for (under 19: the other one). */
const SIGN_OF: Readonly<Record<string, readonly [Pillar, string, string]>> = {
  year: ['year', 'family', 'family'],
  month: ['month', 'work', 'school'],
  day: ['day', 'love', 'close friends'],
  hour: ['time', 'your projects', 'your projects'],
}
/** What a good or a bad match may be said to do: only about the part of life of that sign. */
const ABOUT: Readonly<Record<string, RegExp>> = {
  family: /[Ff]amily/,
  work: /[Ww]ork/,
  school: /[Ss]chool|classmates/,
  love: /[Ll]ove|the two of you|how you feel/,
  'close friends': /[Cc]lose friend/,
  'your projects': /project|make something|ideas/,
}
/** What the page calls a tie between two animals, and the kinds it may stand for. */
const TIES: Readonly<Record<string, readonly ['do' | 'leave', readonly string[]]>> = {
  'a close match for': ['do', ['지지육합']],
  'a good match for': ['do', ['반합', '지지삼합']],
  'the opposite of': ['leave', ['지지충']],
  'a bad match for': ['leave', ['원진']],
  'not a good match for': ['leave', ['지지형', '지지해', '지지파']],
  'clashes with': ['leave', ['지지충', '원진', '지지형', '지지해', '지지파']],
}
/** The day's planet against one of the reader's own: which angles are good, and what the birth planet is about. */
const PLANET_PART: Readonly<Record<string, readonly string[]>> = {
  Sun: ['who you are'],
  Moon: ['feelings'],
  Mercury: ['talking'],
  Venus: ['love', 'people you like'],
  Mars: ['drive'],
  Jupiter: ['growth'],
  Saturn: ['duty'],
}
const ANGLE: Readonly<Record<string, readonly ('do' | 'leave')[]>> = {
  '✶': ['do'],
  '△': ['do'],
  '□': ['leave'],
  '☍': ['leave'],
  '☌': ['do', 'leave'],
}
/** The old named days that may be said, in the words a reader sees: which rows they stand for. */
const NAMED_DAYS: Readonly<Record<string, readonly string[]>> = {
  'it’s a good day to read and write': ['문창'],
  'it’s a good day to learn something new': ['문곡'],
  'it’s a good day to study': ['학당귀인'],
  'it’s a good day to do things yourself': ['건록'],
  'it’s a good day to take the lead': ['장성'],
  'it’s a good day to fix small problems': ['천덕귀인', '월덕귀인'],
  'it’s a good day to meet people': ['금여성'],
  'it’s a good day to look after others': ['천의성'],
  'it’s a good day to listen to your gut': ['천문성'],
  'it’s a day when plans meet pushback': ['겁살'],
  'it’s a day when things get stuck': ['재살'],
  'it’s a day when plans get tangled': ['천라지망'],
  'it’s a day when tempers run hot': ['양인'],
}
const TIE =
  '(a close match for|a good match for|the opposite of|a bad match for|not a good match for)'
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
/** Where each element is strongest and weakest, and where each birth stem rests (the twelve stages). */
const STRONGEST: Record<string, readonly string[]> = {
  Wood: ['Tiger', 'Rabbit'],
  Fire: ['Snake', 'Horse'],
  Earth: ['Snake', 'Horse'],
  Metal: ['Monkey', 'Rooster'],
  Water: ['Pig', 'Rat'],
}
const WEAKEST: Record<string, readonly string[]> = {
  Wood: ['Monkey', 'Rooster'],
  Fire: ['Pig', 'Rat'],
  Earth: ['Pig', 'Rat'],
  Metal: ['Tiger', 'Rabbit'],
  Water: ['Snake', 'Horse'],
}
const RESTS = '甲未 乙戌 丙戌 丁丑 戊戌 己丑 庚丑 辛辰 壬辰 癸未'.split(' ')
const READS = '甲巳 乙午 丙申 丁酉 戊申 己酉 庚亥 辛子 壬寅 癸卯'.split(' ')
/** The four teams of three: the animal of moving and the one of charm for somebody born on a day of the team. */
const TEAMS: ReadonlyArray<readonly [string, string, string]> = [
  ['寅午戌', '申', '卯'],
  ['申子辰', '寅', '酉'],
  ['巳酉丑', '亥', '午'],
  ['亥卯未', '巳', '子'],
]
/** The circles of the five elements, written down a second time: which one beats which, and which one feeds which. */
const BEATS: Record<string, string> = {
  Metal: 'Wood',
  Wood: 'Earth',
  Earth: 'Water',
  Water: 'Fire',
  Fire: 'Metal',
}
const FEEDS: Record<string, string> = {
  Wood: 'Fire',
  Fire: 'Earth',
  Earth: 'Metal',
  Metal: 'Water',
  Water: 'Wood',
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

type Read = { side: 'do' | 'leave'; size: number; bad?: string }
/** Without a mark the window can end on "is that enough": for a sun, or for a cloud. */
const ALONE = /^(?:that alone isn’t enough for a (sun|cloud)|little else speaks (for|against) it)$/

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
  const minor = ageOn(c.b.birthDate, iso) < 19
  const { primary, secondary, avoid } = c.natal.evidence.yongsin
  const helps = [primary, secondary].filter(Boolean)
  const parts = (['year', 'month', 'day', 'time'] as Pillar[]).flatMap((k) => {
    const x = p[k]
    return x ? [STEM_ELEMENT[x[0]], BRANCH_ELEMENT_KO[x[1]]] : []
  })
  const here = c.en.days.find((d) => d.iso === iso)!
  const groups = here.ev!.groups
  const side = sideOf(here.k)
  const unsure = unsurePillars(c)
  const mine = !c.natal.pillarAlts.some(
    (a) =>
      a.pillar === 'day' &&
      unsure.includes('day') &&
      STEM_ELEMENT[a.alt[0]] !== STEM_ELEMENT[p.day[0]]
  )
  const row = (key: string) => groups.find((g) => g.key === key)
  const net = (key: string) => Math.abs((row(key)?.lift ?? 0) - (row(key)?.pull ?? 0))

  /** A pair that adds up to an element the chart has no room for. It is never praised. */
  const madeOf = (x: string, y: string) => Object.keys(MADE).find((m) => MADE[m].test(pairOf(x, y)))
  const costs = (x: string, y: string) => {
    const made = madeOf(x, y)
    return !!made && avoid.includes(elementOf(made) as never)
  }
  const no = (bad: string): Read => ({ side: 'do', size: 0, bad })

  const partOf = (of: string) => SIGN_OF[of][minor ? 2 : 1]
  /** Are these the reader's signs, and does the bracket name their parts of life, no more and no less? */
  const signs = (names: readonly string[], animal: string, words: string | undefined) => {
    for (const of of names) {
      const [pillar] = SIGN_OF[of]
      if (unsure.includes(pillar)) return `unsure pillar ${of}`
      if (p[pillar]?.[1] !== animalOf(animal)) return `wrong sign ${of} ${animal}`
    }
    const want = names.map(partOf)
    const has = words?.split(/, | and /) ?? []
    return want.sort().join() === has.sort().join() ? null : `wrong parts: ${words} on ${iso}`
  }
  /** Every pillar with this animal ('your two Horses'). */
  const twins = (animal: string) =>
    Object.keys(SIGN_OF).filter((of) => {
      const b = p[SIGN_OF[of][0]]?.[1]
      return b && b === animalOf(animal) && !unsure.includes(SIGN_OF[of][0])
    })
  const tie = (words: string, of: string, y: string): Read => {
    const [way, kinds] = TIES[words]
    const at = SIGN_OF[of][0]
    const found = f.relations.filter((r) => r.natalPillar === at).map((r) => r.kind)
    if (!found.some((k) => kinds.includes(k)))
      return no(`wrong tie: ${words} ${y} (${found.join()})`)
    if (way === 'do' && costs(X, y)) return no(`costly pair praised: ${X} ${y}`)
    // Partners that also rub against each other keep one word all month.
    const partner = found.some((k) => ['지지육합', '반합', '지지삼합'].includes(k)) && !costs(X, y)
    if (way === 'leave' && partner) return no(`a partner blamed: ${X} ${y}`)
    return { side: way, size: net(`rel:${f.pillar.branch}|${at}|b`) }
  }
  const add = (a: Read, b: Read): Read =>
    a.bad || b.bad
      ? no((a.bad ?? b.bad)!)
      : a.side !== b.side
        ? no('two sides in one breath')
        : { side: a.side, size: a.size + b.size }
  const element = (way: 'do' | 'leave', ok: boolean): Read =>
    ok ? { side: way, size: net('stem') } : no(`not true of ${E}: ${way}`)

  /** What stands beside the element and the animals: a planet of the reader's own, or an old named day. */
  const others = (words: string): Read | null => {
    const at = /^(?:the )?(\w+) is in a (good|bad) spot for your birth (\w+) \(([^)]+)\)$/.exec(
      words
    )
    if (at) {
      const [, body, good, target, part] = at
      const way = good === 'good' ? 'do' : 'leave'
      const g = groups.find((x) =>
        new RegExp(`^astro:${body} (?:${Object.keys(ANGLE).join('|')}) ${target}$`, 'u').test(x.key)
      )
      if (!g || g.everyone) return no(`no such planet: ${words}`)
      if (target === 'Moon' && c.b.birthTimeUnknown)
        return no(`the birth Moon is a guess: ${words}`)
      const angle = g.key.split(' ')[1]
      const lifts = g.lift > g.pull
      return PLANET_PART[target].includes(part) &&
        ANGLE[angle].includes(way) &&
        lifts === (way === 'do') &&
        Math.abs(g.lift - g.pull) >= 1
        ? { side: way, size: net(g.key) }
        : no(`wrong planet: ${words}`)
    }
    const names = NAMED_DAYS[words]
    if (!names) return null
    const way = words.startsWith('it’s a good day') ? 'do' : 'leave'
    const g = names.map((n) => row(`marker:${n}`)).find((x) => !!x)
    return g && g.lift > g.pull === (way === 'do')
      ? { side: way, size: net(g.key) }
      : no(`not that day: ${words}`)
  }

  /** One fact, from its first word to its last. */
  const fact = (t: string): Read => {
    const the = '(?:the (\\w+) (?:is )?|it’s |the (\\w+), )'
    const PARTS = '(?: \\(([\\w ,]+)\\))?'
    let m = new RegExp(`^${the}${HELPER}$`).exec(t)
    if (m)
      return CHEONEUL_GWIIN_MAP[p.day[0]].includes(f.pillar.branch) && (m[1] ?? m[2] ?? X) === X
        ? { side: 'do', size: net('marker:천을귀인') }
        : no(`wrong helper: ${t}`)
    m = new RegExp(
      `^the (\\w+) and ${SIGN} (\\w+)${PARTS} add up to more (\\w+) than you need$`
    ).exec(t)
    if (m) {
      const made = elementOf(m[5])!
      const ok =
        m[1] === X &&
        madeOf(m[1], m[3]) === m[5] &&
        c.stable &&
        parts.includes(made as never) &&
        avoid.includes(made as never) &&
        !helps.includes(made as never)
      const bad = signs([m[2]], m[3], m[4])
      return bad
        ? no(bad)
        : ok
          ? { side: 'leave', size: net(`rel:${f.pillar.branch}|${SIGN_OF[m[2]][0]}|b`) }
          : no(`wrong pair: ${t}`)
    }
    const MINE = `your (birth-\\w+|two|three) (\\w+?)(?:(?<=your (?:two|three) \\w+)(?:s|en))?${PARTS}`
    const own_ = (which: string, animal: string, words: string | undefined, by: string): Read => {
      const one = /^birth-(\w+)/.exec(which)?.[1]
      const names = one ? [one] : twins(animal)
      if (!one && names.length !== { two: 2, three: 3 }[which])
        return no(`wrong number ${which} ${animal}`)
      const bad = signs(names, animal, words)
      return bad ? no(bad) : names.map((of) => tie(by, of, animal)).reduce(add)
    }
    // Two of a kind that clash: said in words, because nobody expects it of two Horses.
    m = new RegExp(`^(?:the (\\w+)|it) clashes with ${MINE}, as (?:two )?(\\w+) do$`).exec(t)
    if (m)
      return (m[1] ?? X) === X && m[3] === X && m[5] === (X === 'Ox' ? 'Oxen' : `${X}s`)
        ? own_(m[2], m[3], m[4], 'clashes with')
        : no(`wrong twin: ${t}`)
    m = new RegExp(`^${the}${TIE} ${MINE}(?: and (?:${TIE} )?${SIGN} (\\w+)${PARTS})?$`).exec(t)
    if (m) {
      if ((m[1] ?? m[2] ?? X) !== X) return no(`wrong animal: ${t}`)
      const one = own_(m[4], m[5], m[6], m[3])
      if (!m[8]) return one
      const bad = signs([m[8]], m[9], m[10])
      return bad ? no(bad) : add(one, tie(m[7] ?? m[3], m[8], m[9]))
    }
    const pair = f.relations.some((r) => r.kind === '천간합' && r.natalPillar === 'day')
    const heavy = c.stable && avoid.includes(e) && !helps.includes(e)
    const circle = BEATS[E] === O || BEATS[O] === E || FEEDS[O] === E
    const best = primary === e
    const kind = `this kind of ${E} pairs up with your ${O}`
    // One scale for every element: best, good or hard for you.
    const said: Readonly<Record<string, Read>> = {
      [`${E} is best for you`]: element('do', c.stable && best),
      [`${E} is good for you`]: element('do', c.stable && !best && secondary === e),
      [`${E} is hard for you`]: element('leave', heavy),
      [`${E} is usually hard for ${O}, your element`]: element(
        'leave',
        !c.stable && mine && circle
      ),
      [kind]: element('do', pair && mine && !heavy),
      [`${E} is usually hard for you, but ${kind}`]: element('do', pair && mine && heavy),
    }
    const known = said[t]
    if (known)
      return known.side === 'leave' && helps.includes(e) && c.stable ? no(`it helps: ${t}`) : known
    return others(t) ?? no(`not understood: ${t}`)
  }

  /** 'A' · 'A, and B' · 'A, but B, and C'. */
  const facts = (text: string): { reads: Read[]; joins: string[] } | string => {
    // 'Metal is usually hard for you, but this kind of Metal …' is one and the same fact.
    const pieces = text.split(/(?<!usually hard for you), (and|but) /)
    const reads = pieces
      .filter((_, i) => i % 2 === 0)
      .map((t) =>
        fact(
          /^(?:Wood|Fire|Earth|Metal|Water|Mercury|Venus|Mars|Jupiter|Saturn) /.test(t) ? t : low(t)
        )
      )
    const bad = reads.find((r) => r.bad)?.bad
    const joins = pieces.filter((_, i) => i % 2 === 1)
    // "but" turns to the other side, "and" stays on it.
    for (const [i, j] of joins.entries())
      if (!bad && (j === 'but') !== (reads[i].side !== reads[i + 1].side))
        return `"${j}" is wrong: ${text}`
    return bad ?? { reads, joins }
  }

  const theme = (topic: string, way: 'do' | 'leave') =>
    Object.values(THEME_WHY[topic as keyof typeof THEME_WHY][way]).map((w) => w[0])

  /** The reason under a line. null: true. */
  const row_ = (sentence: string, way: 'do' | 'leave'): string | null => {
    const intro = `It’s ${an(E)} ${X} day.`
    if (sentence === intro) return `the name of the day is no reason: ${sentence}`
    // On its own, under a line that has no reason: 'It’s the day of the Rat, a close match for your … (love).'
    const date = /^It’s the day of the (\w+), (.+ \(.+\))\.$/.exec(sentence)
    if (date) {
      if (date[1] !== X) return `wrong day: ${sentence}`
      const all = facts(`the ${X} is ${date[2]}`)
      if (typeof all === 'string') return all
      return all.reads.every((r) => r.side === way) ? null : `wrong way: ${sentence}`
    }
    // A planet of the day at one of the reader's own, for a line saju has nothing for. Its minute is proven in
    // dayKindPick.real.node.test.ts.
    if (/^(?:The Moon|Sun|The Sun|Mercury|Venus|Mars|Jupiter|Saturn) /.test(sentence)) {
      // Two planets that meet stand on the good side here: the hard ones among them never give a reason.
      const good =
        / (?:makes a good angle to|meets) your birth \w+|^The Moon is in your house of(?!.* hard angle)/.test(
          sentence
        )
      return good === (way === 'do') ? null : `wrong way: ${sentence}`
    }
    // What the animal of the day is for somebody born on a day of this element, stem or animal.
    const born = p.day
    const bare = sentence
      .replace(new RegExp(`^It’s an? ${X} day[.,] `), '')
      .replace(new RegExp(`^The ${X} is one of `), 'one of ')
    const stage =
      /^one of the two animals where your own element \((\w+)\) is (strongest|weakest)\.$/.exec(
        bare
      )
    if (stage) {
      const table = stage[2] === 'strongest' ? STRONGEST : WEAKEST
      const true_ = stage[1] === O && table[O].includes(X) && mine
      return true_ && (stage[2] === 'strongest') === (way === 'do')
        ? null
        : `wrong stage: ${sentence}`
    }
    if (/^For you, the \w+ stands for rest\.$/.test(bare))
      return RESTS.includes(born[0] + f.pillar.branch) && !unsure.includes('day') && way === 'do'
        ? null
        : `wrong rest: ${sentence}`
    const star =
      /^For someone born on (?:an? (\w+) day|this kind of (\w+) day), the (\w+) stands for (.+)\.$/.exec(
        bare
      )
    if (star) {
      const [, animal, kind, day, what] = star
      const team = TEAMS.find(([t]) => t.includes(born[1]))!
      const ok =
        day === X &&
        way === 'do' &&
        !unsure.includes('day') &&
        (what === 'reading and writing'
          ? kind === O && READS.includes(born[0] + f.pillar.branch)
          : animal === ANIMAL[born[1]].en &&
            f.pillar.branch === { 'being on the move': team[1], charm: team[2] }[what])
      return ok ? null : `wrong star: ${sentence}`
    }
    const s = sentence.startsWith(`${intro} `) ? sentence.slice(intro.length + 1) : sentence
    // What the day's element means for somebody born on a day of another one.
    const means = theme(TOPIC[f.tenGod], way).find((w) => s.startsWith(w))
    if (means) {
      const ways = [
        E === O
          ? `: it’s ${an(E)} day, and you’re ${E} too.`
          : `: it’s ${an(E)} day, and you’re ${O}.`,
        E === O ? ` when the day and you are both ${E}.` : ` when the day is ${E} and you’re ${O}.`,
        ` on ${an(E)} day.`,
      ]
      return ways.includes(s.slice(means.length)) && mine ? null : `wrong cause: ${sentence}`
    }
    const m = /^([^:]+): (?:it’s the day of the (\w+), )?(.+)\.$/.exec(s)
    if (m) {
      const [, what, animal, because] = m
      if (animal && animal !== X) return `wrong day: ${sentence}`
      // Here the sign stands without its part of life: the sentence itself is about that part.
      const of = new RegExp(SIGN).exec(because)?.[1]
      const part = of && partOf(of)
      const x = fact(
        `${animal ? `the ${X} is ` : ''}${because}`.replace(
          new RegExp(`(${SIGN} \\w+)`),
          of ? `$1 (${part})` : '$1'
        )
      )
      if (x.bad) return x.bad
      if (x.side !== way) return `wrong way: ${sentence}`
      if (!part) return /help|ask/.test(what) ? null : `not about help: ${s}`
      if (!ABOUT[part].test(what)) return `another part of life: ${sentence}`
      const kind = /patience|easy to/.test(what) ? 'leave' : 'do'
      return kind === way ? null : `says the opposite: ${sentence}`
    }
    const all = facts(s.replace(/\.$/, ''))
    if (typeof all === 'string') return all
    return all.reads.every((r) => r.side === way) ? null : `wrong way: ${sentence}`
  }

  /** The "Why:" of the window. */
  const mark = (sentence: string): string | null => {
    // The best day names another one: still to come, for the same part of life, and nothing against it there.
    const top = here.k === 'best' ? anotherDay(c, here) : null
    const next = here.acts!.next
    if (!!next !== !!top) return `does not compare: ${sentence}`
    if (next && top) {
      const [, one, a, close, b] =
        /^(?:Can’t make it that day\? Take (\w+day) the (\d+)\w\w\.|(\w+day) the (\d+)\w\w is almost as good\.)$/.exec(
          next.text
        ) ?? []
      const name = new Date(`${top.iso}T12:00:00Z`).toLocaleDateString('en-US', {
        weekday: 'long',
        timeZone: 'UTC',
      })
      if (next.iso !== top.iso || top.d !== Number(a ?? b) || name !== (one ?? close))
        return `not the next one: ${next.text}`
      if (!!close !== here.score - top.score <= 3) return `how close is it: ${next.text}`
    }
    const intro = `It’s ${an(E)} ${X} day. `
    if (!sentence.startsWith(intro)) return `wrong day: ${sentence}`
    let s = sentence.slice(intro.length)
    const bad = (why: string) => `${why} (${here.k}): ${s}`
    // What is named would not carry the mark alone: then the sentence says that more stands on its side.
    const rest = / A few other things speak (for|against) it too\.$/.exec(s)
    if (rest) {
      s = s.slice(0, rest.index)
      if (side !== (rest[1] === 'for' ? 'do' : 'leave')) return bad('more on the wrong side')
      if (/counts for more/.test(s)) return bad('it has said what counts for more')
      const way = side === 'do' ? 1 : -1
      const untold = groups
        .filter((g) => !here.acts!.keys!.includes(g.key))
        .map((g) => (g.lift - g.pull) * way)
      if (untold.filter((n) => n >= 1).length < 1) return bad('nothing else speaks for it')
    }
    // Nothing that counted has a plain name, and the line has no reason either: the list has them.
    if (s === 'Open “More about this day” for every reason.')
      return side && noReason(here.acts!, here.acts!.side!) ? null : bad('it has a reason')
    if (/birth time/.test(s))
      return unsure.length || !c.stable ? null : bad('birth time is no question')
    if (/^(?:Nothing big speaks|For you it’s a day like)/.test(s))
      return side ? bad('marked') : null

    // Two reasons that pull in two directions, and the one that counts for more.
    const more =
      /^(.+)\. That counts for more than (.+)\.$|^(.+), and that counts for more\.$/.exec(s)
    if (more) {
      const two = facts(more[3] ?? `${more[1]}, but ${more[2]}`)
      if (typeof two === 'string') return two
      const [won, lost] = more[3] ? [two.reads[1], two.reads[0]] : two.reads
      return won.side === side && won.size >= lost.size ? null : bad('not more')
    }
    // A day without a mark: one thing for it, one against it.
    const even = /^It evens out: (.+)\.$/.exec(s)
    if (even) {
      const two = facts(even[1])
      if (typeof two === 'string') return two
      return !side && two.joins.join() === 'but' && two.reads[0].side === 'do'
        ? null
        : bad('does not even out')
    }
    // What is there is not enough for a mark.
    const enough =
      /^(.+?)(?:, but (that alone [^.]+|little else [^.]+)\.|\. Still not enough for a (sun|cloud)\.)$/.exec(
        s
      )
    if (enough) {
      const alone = enough[2] ? ALONE.exec(enough[2]) : null
      if (enough[2] && !alone) return bad('not understood')
      const what = enough[3] ?? alone![1] ?? alone![2]
      const want = what === 'sun' || what === 'for' ? 'do' : 'leave'
      const all = facts(enough[1])
      if (typeof all === 'string') return all
      return !side && all.reads.every((r) => r.side === want) ? null : bad('enough for what')
    }
    // Everything else is built of facts, and the last word is for the mark.
    const reads: Read[] = []
    for (const part of s.replace(/\.$/, '').split('. ')) {
      const all = facts(part)
      if (typeof all === 'string') return all
      reads.push(...all.reads)
    }
    if (side) return reads.at(-1)!.side === side ? null : bad('points the other way')
    return new Set(reads.map((r) => r.side)).size === 2 ? null : bad('only one side')
  }
  return { row: row_, mark }
}
/** A line nothing in either system stands behind: a day without one kind of thing, or something small. */
const noReason = (a: Acts, side: 'do' | 'leave') =>
  a.side === side ? a.basis === 'none' : a[side]?.kind === 'rest'
/** The day to take when it can't be the best one: the strongest later good day of the same kind. */
const anotherDay = (c: Case, best: Case['en']['days'][number]) =>
  c.en.days
    .filter((d) => d.k === 'good' && d.iso > best.iso)
    .filter((d) => best.acts!.kind === 'any' || d.acts!.kind === best.acts!.kind)
    .reduce<typeof best | null>((a, b) => (a && a.score >= b.score ? a : b), null)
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
    for (const b of [ELENA, MARCUS]) cases.push(await build(b, '2027-01'))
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
          days: Object.fromEntries(
            c[L].days.map((d) => [
              d.iso,
              {
                k: d.k,
                title: d.acts?.title,
                ...(d.acts?.under ? { under: d.acts.under } : {}),
                kind: d.acts?.kind,
                things: d.acts?.things,
                saju: d.acts?.sajuWhy,
                west: d.acts?.skyWhy,
                ...(d.acts?.skyNote ? { westNote: d.acts.skyNote } : {}),
                ...(d.acts?.held ? { held: d.acts.held } : {}),
                ...(d.acts?.skyExtra ? { westExtra: d.acts.skyExtra } : {}),
                mark: d.acts?.mark,
                ...(d.acts?.next ? { next: d.acts.next.text } : {}),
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

  it('the lead agrees with the mark, and the two rows never share a kind of thing or argue', () => {
    each((c, d, L) => {
      const a = d.acts!
      const at = `${c.b.birthDate} ${d.iso}`
      // Every day has its lines, whatever the birth time could change.
      expect(a, at).toBeTruthy()
      // A day without a mark opens with the thing to do.
      expect(a.lead, `${at} ${d.k}`).toBe(sideOf(d.k) ?? 'do')
      expect(a[a.lead], at).not.toBeNull()
      if (!a.do || !a.leave) return
      // A day to rest may say both what to do and what can wait.
      if (a.do.kind !== 'rest') expect(a.do.kind, at).not.toBe(a.leave.kind)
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
      expect(all).toBeGreaterThan(1500)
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
        const check = (act: typeof a.do, key: 'why' | 'short', side: 'do' | 'leave') => {
          const s = act?.[key]
          if (!s) return
          // A small thing stands beside the day's element, whatever that does: it only has to be true.
          const both = noReason(a, side) ? (['do', 'leave'] as const) : [side]
          const wrongs = both.map((x) => read.row(s, x))
          // Or it is what the window says about the mark.
          const same = noReason(a, side) && !!a.mark?.startsWith(s)
          const e = !same && wrongs.every(Boolean) && wrongs[0]
          if (e) wrong.push(`${c.b.birthDate} ${d.iso} ${key} [${s}] ${e}`)
          else proven++
        }
        for (const key of ['why', 'short'] as const) {
          check(a.do, key, 'do')
          check(a.leave, key, 'leave')
        }
        const e = a.mark && read.mark(a.mark)
        if (e) wrong.push(`${c.b.birthDate} ${d.iso} ${d.k} ${e}`)
        else if (a.mark) proven++
      }
    expect(wrong, wrong.join('\n')).toEqual([])
    expect(proven).toBeGreaterThan(2500)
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
      const named = d.acts!.keys!.filter((k) =>
        d.ev!.groups.some((g) => g.key === k && g.system === 'saju')
      )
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

  it('every day is named after its kind, and a mark is part of the name', () => {
    const names = new Set<string>()
    each((_c, d, L) => {
      const a = d.acts!
      names.add(`${L} ${a.title}`)
      const way =
        a.side === 'leave'
          ? 'wait'
          : d.k === 'best' || d.k === 'good' || d.k === 'easy'
            ? (d.k as 'best')
            : 'none'
      expect(a.title, d.iso).toMatch(
        {
          en: {
            best: /^Best day (?:for|to|of) /,
            good: /^Good day (?:for|to) |^A good day$/,
            none: /^Okay day (?:for|to) /,
            wait: /: another day$/,
            easy: /^Good day for rest$/,
          },
          ko: {
            best: /가장 좋은 날$/,
            good: /좋은 날$/,
            none: / 괜찮은 날$/,
            wait: /[은는] 다른 날에$/,
            easy: /^쉬기 좋은 날$/,
          },
        }[L][way]
      )
    })
    expect(names.size).toBeGreaterThan(20)
  })

  it('two days with the same reasons and different marks never read alike', () => {
    // The element side, the animals and what they do, exactly as the window names them.
    const LEVEL: Record<string, number> = { easy: 0, mixed: 1, ordinary: 1, good: 2, best: 2 }
    for (const c of cases) {
      const told = new Map<string, { iso: string; k: string }>()
      for (const d of c.en.days) {
        const why = d.acts!.mark
        if (!why) continue
        const e = STEM_ELEMENT[c.facts.get(d.iso)!.pillar.stem]
        const E = ELEMENT_WORD[e].en
        const said = why.replace(/^It’s an? \w+ \w+ day\. /, '').replace(new RegExp(E, 'g'), 'X')
        // "It evens out" and "that alone isn’t enough" say themselves why there is no mark.
        if (/evens out|isn’t enough|little else|Still not enough|counts for more/.test(said))
          continue
        const before = told.get(said)
        if (before)
          expect(LEVEL[before.k], `${c.b.birthDate} ${before.iso} ${d.iso}: ${said}`).toBe(
            LEVEL[d.k]
          )
        told.set(said, d)
      }
    }
  })

  it('and in Korean: one sentence, one kind of mark', () => {
    const LEVEL: Record<string, number> = { easy: 0, mixed: 1, ordinary: 1, good: 2, best: 2 }
    for (const c of cases) {
      const told = new Map<string, (typeof c.ko.days)[number]>()
      for (const d of c.ko.days) {
        const said = d.acts!.mark?.replace(/^.+?의 날이에요\. /, '')
        if (!said) continue
        const before = told.get(said)
        if (before)
          expect(LEVEL[before.k], `${c.b.birthDate} ${before.iso} ${d.iso}: ${said}`).toBe(
            LEVEL[d.k]
          )
        told.set(said, d)
      }
    }
  })

  it('an element stands on one side for a whole month', () => {
    for (const c of cases) {
      const side = new Map<string, string>()
      for (const d of c.en.days) {
        const E = ELEMENT_WORD[STEM_ELEMENT[c.facts.get(d.iso)!.pillar.stem]].en
        const why = d.acts!.mark ?? ''
        // The kind that pairs up with the reader’s own element is told apart in the sentence itself.
        if (/pairs up/.test(why)) continue
        const good = new RegExp(`${E} is (?:best|good) for you`)
        const hard = new RegExp(`${E} is (?:usually )?hard for`)
        const now = good.test(why) ? 'good' : hard.test(why) ? 'hard' : null
        if (!now) continue
        expect(side.get(E) ?? now, `${c.b.birthDate} ${d.iso} ${why}`).toBe(now)
        side.set(E, now)
      }
    }
  })

  it('a kind of thing comes up a few times a month, not every third day', () => {
    for (const c of cases) {
      const n: Record<string, number> = {}
      for (const d of c.en.days)
        for (const way of ['do', 'leave'] as const) {
          const kind = d.acts![way]?.kind
          if (kind && kind !== 'rest') n[`${way} ${kind}`] = (n[`${way} ${kind}`] ?? 0) + 1
        }
      for (const [what, times] of Object.entries(n)) {
        const own = c.en.days.filter((d) => `${d.acts!.side} ${d.acts!.kind}` === what).length
        // A second line fills up a few of a kind, whatever the days themselves are for. A big tie the sentence
        // of the mark leaves out is said however often its kind has come up, so a month may have one or two more.
        expect(times, `${c.b.birthDate} ${c.ym} ${what}`).toBeLessThanOrEqual(Math.max(5, own))
        expect(own, `${c.b.birthDate} ${c.ym} ${what}`).toBeLessThanOrEqual(7)
      }
    }
  })

  it('the best day names another day only when that one can stand in for it', () => {
    let best = 0
    let named = 0
    for (const c of cases)
      for (const d of c.en.days) {
        if (d.k !== 'best') continue
        best++
        const { next, mark } = d.acts!
        const ko = c.ko.days.find((x) => x.iso === d.iso)!.acts!
        expect(ko.next?.iso).toBe(next?.iso)
        // A sentence of its own: the page leaves it out once the best day, or that other one, is over.
        expect(mark).not.toMatch(/Can’t make it|almost as good/)
        if (!next) continue
        expect(ko.next!.text).toMatch(/다음으로 좋아요\.$|거의 그만큼 좋아요\.$/)
        named++
        const other = c.en.days.find((x) => x.iso === next.iso)!
        const at = `${c.b.birthDate} ${d.iso} ${other.iso}`
        // Still to come, for the same kind of thing, and without a word against it there.
        expect(other.iso > d.iso, at).toBe(true)
        expect(other.k, at).toBe('good')
        if (d.acts!.kind === 'any') continue
        expect(other.acts!.kind, at).toBe(d.acts!.kind)
        expect(other.acts!.leave?.kind, at).not.toBe(d.acts!.kind)
      }
    expect(best).toBeGreaterThan(20)
    expect(named).toBeGreaterThan(5)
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
      new Set(ALL_LINES.filter((r) => r.slice(2).includes(need)).flatMap((r) => [r[0], r[1]]))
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
    for (const [en, , ...needs] of rows(TO_DO)) {
      if (/\b(?:lunch|brunch|breakfast|(?<!next )morning)\b/i.test(en))
        expect(needs, en).toContain('early')
      if (/\b(dinner|evening|dishes)\b/i.test(en)) expect(needs, en).toContain('late')
    }
  })

  it('the line under the birthday: born on which day, one habit, what suits, and an honest word without a birth time', () => {
    const habits = new Set<string>()
    for (const c of cases) {
      const { who, signs } = c.en.key!
      const none = c.b.birthTimeUnknown
      if (who) {
        expect(/No birth time: even the best day may change\./.test(who.text), c.b.birthDate).toBe(
          none
        )
        expect(/태어난 시각이 없으면/.test(c.ko.key!.who!.text)).toBe(none)
        // Which days suit: with a birth time only, where the honest sentence does not need the room.
        expect(/Best for you: \w+ days\./.test(who.text)).toBe(!none && /born on/.test(who.text))
        // Two lines on a phone, and one for what follows.
        const first = /^In Korean astrology[^.]*\./.exec(who.text)?.[0] ?? ''
        expect(first.length, first).toBeLessThanOrEqual(90)
        const habit = /born on an? \w+ day: ([^.]+)\./.exec(who.text)?.[1]
        if (habit) habits.add(habit)
      }
      expect(signs.length).toBeLessThanOrEqual(none ? 3 : 4)
      if (none) expect(signs.some((s) => s.part === 'Projects')).toBe(false)
      expect(!!c.ko.key!.who).toBe(!!who)
    }
    expect(habits.size).toBeGreaterThan(4)
  })

  it('weekends and days off never assume an office day', () => {
    const week = new Set(rows([...TO_DO, 'leave'], 'week').map((r) => r[0]))
    expect(week.size).toBeGreaterThan(20)
    const shut = new Set(ALL_LINES.filter((r) => r.slice(2).includes('open')).map((r) => r[0]))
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
        if (unsurePillars(c).includes('day')) expect(said).not.toMatch(/birth-day/)
        if (!c.stable)
          expect(said).not.toMatch(/is (?:best|good|hard|usually hard) for you|than you need/)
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
      const [h, m] = (alt?.switchHm ?? '0:0').split(':').map(Number)
      const minutes = alt?.altBefore ? h * 60 + m : 1440 - h * 60 - m
      // A few minutes after midnight are no question worth asking.
      expect(!!c.en.key!.turn).toBe(!!alt && minutes >= 15)
      if (c.en.key!.turn) {
        expect(c.en.key!.turn).toMatch(
          /^Born (?:after \d+:\d\d (?:am|pm)\? In Korean astrology that already counts as the next day|before \d+:\d\d (?:am|pm)\? In Korean astrology that still counts as the day before)\. Add your birth time\.$/
        )
        expect(c.ko.key!.turn).toMatch(
          /태어났다면 사주에서는 (?:아직 그 전날|벌써 다음 날)이에요\. 태어난 시각을 넣어 주세요\.$/
        )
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
      expect(said.replace(/[Ww]ork with (?:your hands|classmates)/g, '')).not.toMatch(
        L === 'en' ? /\bwork\b|\bboss\b|coworker|\bjob\b|laptop/i : /일터|업무|상사|동료|출근|회사/
      )
      expect(c[L].key!.signs.map((s) => s.part)).not.toContain(L === 'en' ? 'Work' : '일')
    })
    expect(seen).toBeGreaterThan(100)
  })

  it('they, them and their stand for somebody the same line has named', () => {
    const NAMED =
      /\b(?:somebody|someone|person|friend|coworker|family|relative|parent|neighbor|roommate|partner|brother|sister|cousin|child|kid|teacher|boss|classmate|couple|people)\b/i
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

  const january = (b: Case['b'], d: number, L: Lang = 'en') =>
    cases.find((c) => c.b === b && c.ym === '2027-01')![L].days.find((x) => x.d === d)!

  it('a day to take it easy never asks for a start', () => {
    const START: Record<Lang, RegExp> = {
      en: /don’t wait|\bstart(?:ed|s)?\b(?! over)|right now|putting off|put off|something new|leave at 90%|never got around|hardest thing|weakest part|before it’s perfect/i,
      ko: /기다리지 마세요|시작|미뤄 (?:둔|온)|바로 하세요|제일 어려운/,
    }
    // Every line that means it carries its mark, and none of them stands on such a day.
    const tagged = new Set(
      ALL_LINES.filter((r) =>
        r.slice(2).some((t) => ['start', 'begin', 'wait'].includes(t as string))
      ).flatMap((r) => [r[0], r[1]])
    )
    expect(tagged.size).toBeGreaterThan(40)
    let easy = 0
    each((c, d, L) => {
      if (d.k !== 'easy') return
      easy++
      for (const row of actRows(d)) {
        const at = `${c.b.birthDate} ${d.iso} ${row.text}`
        expect(tagged.has(row.text), at).toBe(false)
        // 'Don’t start two things' is no start: only what the line asks for counts.
        if (row.side === 'do') expect(row.text, at).not.toMatch(START[L])
        expect(row.text, at).not.toMatch(L === 'en' ? /^Don’t wait/ : /기다리지 마세요/)
        expect(row.because ?? '', at).not.toMatch(
          L === 'en'
            ? /start what you’ve put off|wait too long|take charge/
            : /손대기가 쉬워요|미루기 쉬워요|앞장서기가 쉬워요/
        )
      }
    })
    expect(easy).toBeGreaterThan(200)
  })

  it('the name of the day is never the reason: neither on the Today card nor in the window', () => {
    let small = 0
    let told = 0
    each((c, d, L) => {
      for (const r of actRows(d))
        for (const why of [r.why, r.because]) {
          if (!why) continue
          expect(why, `${c.b.birthDate} ${d.iso} ${r.text}`).not.toMatch(
            L === 'en' ? /^It’s an? \w+ \w+ day\.$/ : /^[가-힣]+ [가-힣]+의 날이에요\.$/
          )
        }
      const lead = actRows(d)[0]
      if (!noReason(d.acts!, lead.side)) return expect(lead.why).toBeTruthy()
      small++
      if (!lead.why) return
      told++
      // It fits under the line of the card, and it is about what gave the day its mark, or held it back.
      expect(lead.why.length, lead.why).toBeLessThanOrEqual(L === 'en' ? 90 : 45)
      expect(d.acts!.mark, `${c.b.birthDate} ${d.iso}`).toBeTruthy()
    })
    expect(small).toBeGreaterThan(100)
    expect(told / small).toBeGreaterThan(0.97)
  })

  it('a line for a meeting or a class never stands on a day against work or school', () => {
    const meet = new Set(
      rows(TO_DO)
        .filter((r) => r.slice(2).includes('meet'))
        .map((r) => r[0])
    )
    expect(meet.size).toBeGreaterThan(5)
    let against = 0
    for (const c of cases)
      for (const d of c.en.days) {
        const work = c.facts.get(d.iso)!.relations.filter((r) => r.natalPillar === 'month')
        const bad = TIES['clashes with'][1].concat(TIES['the opposite of'][1])
        if (!work.some((r) => bad.includes(r.kind)) || unsurePillars(c).includes('month')) continue
        // The Monkey and the Snake are partners and rub against each other at once: one word, the kind one.
        if (work.some((r) => TIES['a good match for'][1].concat('지지육합').includes(r.kind)))
          continue
        against++
        expect(meet.has(d.acts!.do?.text ?? ''), `${d.iso} ${d.acts!.do?.text}`).toBe(false)
      }
    expect(against).toBeGreaterThan(40)
  })

  it('no hard talk on a day on which the reader argues easily', () => {
    const hard = new Set(
      rows(TO_DO)
        .filter((r) => r.slice(2).includes('hard'))
        .map((r) => r[0])
    )
    expect([...hard].sort()).toEqual([
      'Ask the question on your mind.',
      'Have the hard talk you keep putting off.',
      'Say what you practice in the shower.',
      'Say what you really think of the plan.',
      'Tell one person what’s bothering you.',
      'Turn down the thing you never wanted.',
    ])
    let said = 0
    for (const c of cases)
      for (const d of c.en.days) {
        if (!hard.has(d.acts!.do?.text ?? '')) continue
        said++
        expect(d.acts!.leave?.why ?? '', `${d.iso}`).not.toMatch(/easy to (?:argue|get annoyed)/)
        expect(['date', 'family'], d.iso).not.toContain(d.acts!.leave?.kind)
      }
    expect(said).toBeGreaterThan(2)
  })

  it('no line to leave about love on a day whose animal is a match for the birth day', () => {
    // Snake and Monkey are a close match and rub as well. The match counts.
    let [seen, both] = [0, 0]
    each((c, d) => {
      const own = c.facts
        .get(d.iso)!
        .relations.filter((r) => r.natalPillar === 'day')
        .map((r) => r.kind)
      const match = own.some((k) => ['지지육합', '반합', '지지삼합'].includes(k))
      both += +(match && own.some((k) => ['지지형', '지지해', '지지파'].includes(k)))
      const { side, leave } = d.acts!
      if (side !== 'do' || leave?.kind !== 'date') return
      seen++
      expect(match, `${d.iso} ${leave.why}`).toBe(false)
    })
    expect(seen).toBeGreaterThan(5)
    expect(both).toBeGreaterThan(5)
  })

  it('a reason has a name: no small things that add up, no verdict of a whole system', () => {
    each((c, d, L) => {
      const said = [
        d.acts!.mark,
        ...actRows(d).map((r) => r.because),
        ...actRows(d).map((r) => r.why),
      ].join(' ')
      expect(said, `${c.b.birthDate} ${d.iso}`).not.toMatch(
        L === 'en'
          ? /small(?:er)? (?:things|reasons?)|Western astrology|single big reason/i
          : /작은 이유|작은 것|서양 (?:점성|별점)|큰 이유/
      )
    })
  })

  it('what is the same for everybody is never a reason of the reader’s, and is not shown', () => {
    let shared = 0
    for (const c of cases)
      for (const d of c.en.days) {
        for (const key of d.acts!.keys!)
          expect(d.ev!.groups.find((g) => g.key === key)?.everyone, `${d.iso} ${key}`).toBeFalsy()
        const west = westReason(d.ev!, d.acts!.keys)
        if (west) {
          expect(west.everyone, d.iso).toBeUndefined()
          expect(west.long, d.iso).toMatch(/\byour?\b/)
        } else if (d.ev!.astro?.everyone) shared++
        // And no word from a textbook: a planet at the reader's own planet, or an animal, an element, the hours.
        for (const r of [...foldReasons(d.ev!, d.acts!.keys), ...(west ? [west] : [])])
          expect(`${r.key} ${r.long}`, d.iso).not.toMatch(
            /Lilith|Chiron|Lot of|North Node|South Node|pattern/
          )
      }
    expect(shared).toBeGreaterThan(20)
  })

  it('one scale of words for the elements on the whole page', () => {
    for (const c of cases) {
      const { primary, secondary, avoid } = c.natal.evidence.yongsin
      const word = (E: string) => {
        const e = elementOf(E)
        return e === primary
          ? 'best'
          : e === secondary
            ? 'good'
            : avoid.includes(e as never)
              ? 'hard'
              : 'neither good nor hard'
      }
      for (const d of c.en.days) {
        const said = [
          c.en.key!.who?.text,
          d.acts!.mark,
          ...actRows(d).flatMap((r) => [r.because, r.why]),
          ...d.ev!.groups.flatMap((g) => [g.text, g.long]),
        ].filter((x): x is string => !!x)
        for (const s of said) {
          const at = `${c.b.birthDate} ${d.iso} ${s}`
          expect(s, at).not.toMatch(
            /suits? you|you need (?:most|least)|second-best|hardest element|(?:helps|harder for) your chart|good match for your chart/i
          )
          for (const [, E, how] of s.matchAll(
            /\b(Wood|Fire|Earth|Metal|Water)(?: is|, which is) (best|good|hard|neither good nor hard) for you\b/g
          ))
            expect(how, at).toBe(word(E))
        }
        for (const E of d.hoursOf?.flat() ?? []) expect(['best', 'good']).toContain(word(E))
      }
      if (c.stable) expect(c.en.key!.best).toBe(ELEMENT_WORD[primary as '수'].en)
      else expect(c.en.key!.best).toBeUndefined()
    }
  })

  it('the lines of a marked day assume no event and never fill the whole day', () => {
    for (const [en, ko] of rows(TO_DO)) {
      expect(en).not.toMatch(
        /\bwhole (?:day|evening|afternoon|morning)\b|\ball (?:day|evening|afternoon)\b|\bone day\b|news\b|raise a glass|you’ve been working on/i
      )
      expect(ko, en).not.toMatch(/하루를|하루 종일|통째로 (?!내가)|소식|준비해 온/)
    }
  })

  it('the biggest animal tie of a day is named, on whichever side it stands', () => {
    let checked = 0
    for (const c of cases)
      for (const d of c.en.days) {
        const a = d.acts!
        if (!a.mark) continue
        const f = c.facts.get(d.iso)!
        const rel = d
          .ev!.groups.flatMap((g) => {
            const m = /^rel:(.)\|(year|month|day|time)\|b$/.exec(g.key)
            const size = Math.abs(g.lift - g.pull)
            return m && size >= 2.5 && !unsurePillars(c).includes(m[2] as Pillar)
              ? [{ key: g.key, size, way: g.lift > g.pull ? 'do' : 'leave', at: m[2] }]
              : []
          })
          // A pair that only adds up to an element is no tie anybody could check in one word.
          .filter(({ at, way }) =>
            f.relations.some(
              (r) =>
                r.natalPillar === at &&
                (way === 'do'
                  ? ['지지육합', '반합', '지지삼합']
                  : TIES['clashes with'][1]
                ).includes(r.kind)
            )
          )
          .sort((x, y) => y.size - x.size)
        const top = rel[0]
        if (!top || (rel[1] && rel[1].size === top.size)) continue
        // A helper animal that counted for as much on the same side is the bigger name.
        const helper = d.ev!.groups.find((g) => g.key === 'marker:천을귀인')
        if (top.way === 'do' && helper && helper.lift - helper.pull >= top.size) {
          expect(a.keys, `${c.b.birthDate} ${d.iso} ${a.mark}`).toContain(helper.key)
          continue
        }
        // An element that did more for the mark on the same side can stand alone.
        const stem = d.ev!.groups.find((g) => g.key === 'stem')
        const net = stem ? stem.lift - stem.pull : 0
        const forIt = d.k === 'good' || d.k === 'best' ? 'do' : d.k === 'easy' ? 'leave' : null
        if (forIt === top.way && net > 0 === (forIt === 'do') && Math.abs(net) >= top.size) continue
        checked++
        expect(a.keys, `${c.b.birthDate} ${d.iso} ${d.k} ${a.mark}`).toContain(top.key)
      }
    expect(checked).toBeGreaterThan(400)
  })

  it('two people, January 2027: the days a careful reader stopped at', () => {
    const mark = (b: Case['b'], d: number) => january(b, d).acts!.mark
    // The other day is for the family as well, and still to come.
    expect(january(ELENA, 11).acts!.title).toBe('Best day for family')
    expect(january(ELENA, 11).acts!.next).toEqual({
      iso: '2027-01-24',
      text: 'Can’t make it that day? Take Sunday the 24th.',
    })
    expect(january(ELENA, 24).acts!.title).toBe('Good day for family')
    // His best day is for love, and no good day after it is: then nothing is promised.
    expect(january(MARCUS, 17).k).toBe('best')
    expect(january(MARCUS, 17).acts!.next).toBeUndefined()
    // The biggest tie of the day is said, also where it speaks against the rest.
    expect(mark(ELENA, 18)).toMatch(/the opposite of your birth-day Rabbit \(love\)/)
    expect(mark(ELENA, 30)).toMatch(/the opposite of your birth-day Rabbit \(love\)/)
    expect(mark(MARCUS, 28)).toMatch(/a bad match for your birth-day Rat \(love\)/)
    // Two Horses: four words say why they clash.
    expect(mark(ELENA, 27)).toMatch(
      /clashes with your birth-month Horse \(work\), as two Horses do/
    )
    // One minute after midnight is no question.
    expect(cases.find((c) => c.b === MARCUS)!.en.key!.turn).toBeUndefined()
  })

  it('a line to leave is a don’t in both languages', () => {
    // The sign in front of it stands for a don't, so nothing to do may stand there.
    for (const [en, ko] of rows(['leave'])) {
      expect(en).toMatch(/^Don’t /)
      expect(ko, en).toMatch(/지는? (?:마세요|말고)/)
    }
    for (const [en] of rows(TO_DO)) expect(en).not.toMatch(/^Don’t /)
  })

  it('lines that must not meet are lines of the tables', () => {
    const all = new Set(ALL_LINES.map((r) => r[0]))
    for (const [a, others] of Object.entries(NOT_TOGETHER))
      for (const x of [a, ...others]) expect(all.has(x), x).toBe(true)
  })

  it('every line keeps the rules of the page (EN and KO)', () => {
    for (const [en, ko] of ALL_LINES) {
      expect(honestyViolations(en), en).toEqual([])
      expect(en.length, en).toBeLessThanOrEqual(54)
      expect(ko, en).toMatch(/[가-힣]/)
      expect(en).not.toMatch(/today|tonight|tomorrow you|\bsign\b(?! up| it)|helper animal|['"]/i)
      expect(ko).not.toMatch(/오늘|사주|별자리|기운|흐름|에너지|하늘은|별은/)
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
