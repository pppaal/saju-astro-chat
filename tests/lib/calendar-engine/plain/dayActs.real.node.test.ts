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
const { BEST_LINES, DO_LINES, LEAVE_LINES, TITLES } =
  await import('@/lib/calendar-engine/plain/dayActWords')
const { lunarYearAnimal } = await import('@/lib/calendar-engine/plain/lunarYearAnimal')
const { longestSpan } = await import('@/lib/calendar-engine/plain/hourSpan')
const { actRows, foldReasons, signTable } = await import('@/lib/calendar-engine/plain/dayAnswer')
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

/** 'birth-month' → the pillar, and the only words that may stand for it. */
const SIGN_OF: Readonly<Record<string, readonly [Pillar, readonly string[]]>> = {
  year: ['year', ['family']],
  month: ['month', ['work', 'school']],
  day: ['day', ['close people']],
  hour: ['time', ['your projects']],
}
const SIGN = '[Yy]our birth-(year|month|day|hour)'
const PART = '(family|work|school|close people|your projects)'
/** What the page calls a tie between two animals, and the kinds it may stand for. */
const TIES: ReadonlyArray<readonly [RegExp, 'do' | 'leave', readonly string[]]> = [
  [/^(?:the classic match for|are a classic pair|goes hand in hand with)$/, 'do', ['지지육합']],
  [/^(?:a good match for|are a good match|goes well with)$/, 'do', ['반합', '지지삼합']],
  [/^(?:the opposite of|are opposites|goes against)$/, 'leave', ['지지충']],
  [/^(?:a bad match for|don’t get along|doesn’t get along with)$/, 'leave', ['원진']],
  [
    /^(?:an awkward match for|are an awkward match|doesn’t mix well with)$/,
    'leave',
    ['지지형', '지지해', '지지파'],
  ],
]
/** What an element is for with a birthday of another one: [kind side ×2, flip side ×2]. */
const THEME: Record<string, readonly [string, string, string, string]> = {
  talk: ['saying what you think', 'speaking up', 'too much talk', 'saying more than you meant to'],
  things: [
    'getting things done',
    'checking things off your list',
    'errands that pile up',
    'too much on your list',
  ],
  duty: [
    'keeping promises',
    'doing what you said you’d do',
    'duties that pile up',
    'taking on too much for others',
  ],
  learn: [
    'learning and being looked after',
    'learning from someone who knows',
    'overthinking',
    'going over the same thing again',
  ],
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
/** The two circles of the five elements, written down a second time: who feeds whom, who holds whom. */
const FEEDS: Record<string, readonly [string, string]> = {
  Wood: ['Fire', 'Wood feeds Fire'],
  Fire: ['Earth', 'Fire leaves Earth behind'],
  Earth: ['Metal', 'Metal comes out of Earth'],
  Metal: ['Water', 'Water forms on cold Metal'],
  Water: ['Wood', 'Water makes Wood grow'],
}
const HOLDS: Record<string, readonly [string, string]> = {
  Wood: ['Earth', 'Wood holds Earth in place'],
  Fire: ['Metal', 'Fire gives Metal its shape'],
  Earth: ['Water', 'Earth keeps Water in its banks'],
  Metal: ['Wood', 'Metal trims Wood'],
  Water: ['Fire', 'Water keeps Fire in check'],
}
/** The same second circle at its worst: what it does, the same with 'it', and as hard work. */
const BEATS: Record<string, readonly [string, string, string]> = {
  Metal: ['Metal cuts Wood', 'Metal cuts it', 'cutting Wood'],
  Wood: ['Wood breaks up Earth', 'Wood breaks it up', 'breaking up Earth'],
  Earth: ['Earth dams up Water', 'Earth dams it up', 'damming up Water'],
  Water: ['Water puts out Fire', 'Water puts it out', 'putting out Fire'],
  Fire: ['Fire melts Metal', 'Fire melts it', 'melting Metal'],
}
const TAKES: Record<string, string> = {
  Wood: 'Fire burns Wood',
  Fire: 'Earth smothers Fire',
  Earth: 'Metal is dug out of Earth',
  Metal: 'Water makes Metal rust',
  Water: 'Wood drinks up Water',
}
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** Birth time unknown: pillars that are another one for two hours of the birth date or more. */
const unsurePillars = (c: Case) =>
  c.natal.pillarAlts
    .filter((a) => {
      const [h, m] = a.switchHm.split(':').map(Number)
      return (a.altBefore ? h * 60 + m : 1440 - h * 60 - m) >= 120
    })
    .map((a) => a.pillar as Pillar)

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
  const has = (x: string) => parts.filter((y) => y === elementOf(x)).length
  const here = c.en.days.find((d) => d.iso === iso)!
  const unsure = unsurePillars(c)
  const month =
    'January February March April May June July August September October November December'
      .split(' ')
      .at(Number(iso.slice(5, 7)) - 1)
  const lifts = (d: typeof here) => d.ev!.groups.filter((g) => g.lift > g.pull).length
  const pulls = (d: typeof here) => d.ev!.groups.reduce((n, g) => n + g.pull, 0)
  /** A pair that adds up to an element the chart has no room for. It is never praised. */
  const costs = (x: string, y: string) => {
    const made = Object.keys(MADE).find((m) => MADE[m].test(pairOf(x, y)))
    return !!made && avoid.includes(elementOf(made) as never)
  }
  const goods = c.en.days.filter((d) => d.k === 'good' || d.k === 'best')
  const others = c.en.days.filter((d) => d !== here)

  // The name of the day in front, then the sentence itself.
  const named = /^It’s an? ([A-Z]\w+)(?: ([A-Z]\w+))? day(?:\. |(?=,))/.exec(sentence)
  if (named && ![named[1], named[2]].filter(Boolean).every((w) => w === X || w === E))
    return `wrong day: ${sentence}`
  let s = named ? sentence.slice(named[0].length) : sentence

  // What sets the best day apart, counted here over the whole month.
  const both = / No other good day in (\w+) has both\.$/.exec(s)
  const little = / It wins by a little: (\w+) the (\d+)(st|nd|rd|th) is almost as good\.$/.exec(s)
  const most = / (\d+) things speak for it, more than on any other day in (\w+)\.$/.exec(s)
  const least = / Of all the good days in (\w+), it has the least against it\.$/.exec(s)
  const wins = both ?? little ?? most ?? least
  if (wins) {
    if (here.k !== 'best') return `not the best day: ${s}`
    if ([both?.[1], most?.[2], least?.[1]].some((m) => m && m !== month)) return `month: ${s}`
    if (both) {
      // The element suits the reader, and the animal is a helper or gets along with one of theirs.
      const helper = /helper animal/.test(s)
      const friendly = (d: typeof here) => {
        const x = c.facts.get(d.iso)!
        return helper
          ? CHEONEUL_GWIIN_MAP[p.day[0]].includes(x.pillar.branch)
          : (['year', 'month', 'day', 'time'] as Pillar[]).some(
              (k) =>
                p[k] &&
                !unsure.includes(k) &&
                x.relations.some(
                  (r) =>
                    r.natalPillar === k &&
                    ['지지육합', '반합', '지지삼합'].includes(r.kind) &&
                    !costs(ANIMAL[x.pillar.branch].en, ANIMAL[p[k]![1]].en)
                )
            )
      }
      const two = goods.filter(
        (d) => helps.includes(STEM_ELEMENT[c.facts.get(d.iso)!.pillar.stem] as never) && friendly(d)
      )
      if (two.length !== 1 || two[0].iso !== iso) return `not the only one: ${s}`
    }
    if (little) {
      const next = c.en.days.find((d) => Number(d.iso.slice(8)) === Number(little[2]))!
      const name = new Date(`${next.iso}T12:00:00Z`).toLocaleDateString('en-US', {
        weekday: 'long',
        timeZone: 'UTC',
      })
      const top = Math.max(...others.map((d) => d.score))
      if (name !== little[1] || next.score !== top || here.score - top > 3) return `not close: ${s}`
    }
    if (most && (lifts(here) !== Number(most[1]) || others.some((d) => lifts(d) >= lifts(here))))
      return `wrong count: ${s}`
    if (least && goods.some((d) => d !== here && pulls(d) <= pulls(here))) return `not least: ${s}`
    s = s.slice(0, wins.index)
  }

  // The element in front of a second reason. Behind 'but' stands the side that won.
  const front =
    /^(?:(\w+) (suits you best of all|suits you|is a good element for you), (and|but) |Even on an? ([A-Z]\w+) day, |(\w+) isn’t one of your best elements, but |You don’t need more (\w+), and |([A-Z][\w ]+?), your own element, and )/.exec(
      s
    )
  if (front) {
    const [all, good, how, join, even, other, enough, beats] = front
    const word = good ?? even ?? other ?? enough
    if (word && word !== E) return `wrong element: ${s}`
    if (!c.stable) return `unsure balance: ${s}`
    if ((good || even) && !helps.includes(e)) return `does not suit: ${s}`
    if (how === 'suits you best of all' && primary !== e) return `not the best: ${s}`
    if ((good || even) && side !== (join === 'and' ? 'do' : 'leave')) return `wrong way: ${s}`
    if (other && (helps.includes(e) || side !== 'do')) return `wrong but: ${s}`
    if (enough && (!heavyOnes.includes(e) || !has(E) || side !== 'leave')) return `needed: ${s}`
    if (beats && (beats !== BEATS[E][0] || HOLDS[E][0] !== O || side !== 'leave'))
      return `wrong beat: ${s}`
    s = upper(s.slice(all.length))
  }

  // Two animals.
  const sign = (of: string, animal: string, part: string) => {
    const [pillar, words] = SIGN_OF[of]
    if (unsure.includes(pillar)) return `unsure pillar: ${s}`
    if (p[pillar]?.[1] !== animalOf(animal)) return `wrong sign: ${s}`
    if (!words.includes(part)) return `wrong part: ${s}`
    if (pillar === 'month' && (part === 'school') !== ageOn(c.b.birthDate, iso) < 19)
      return `wrong part for the age: ${s}`
    return null
  }
  const tie = (x: string, words: string, of: string, y: string): string | null => {
    if (x !== X) return `wrong animal: ${s}`
    const t = TIES.find(([re]) => re.test(words))
    const kinds = f.relations.filter((r) => r.natalPillar === SIGN_OF[of][0]).map((r) => r.kind)
    if (!t || t[1] !== side || !kinds.some((k) => t[2].includes(k)))
      return `wrong tie: ${s} (${kinds.join()})`
    return side === 'do' && costs(x, y) ? `costly pair praised: ${s}` : null
  }
  let m = new RegExp(
    `^The (?:same )?(\\w+) is (.+?) ${SIGN} (\\w+)(?:, which stands for | \\()${PART}\\)?\\.$`
  ).exec(s)
  if (m) return sign(m[3], m[4], m[5]) ?? tie(m[1], m[2], m[3], m[4])
  m = new RegExp(`^, (.+?) ${SIGN} (\\w+) \\(${PART}\\)\\.$`).exec(s)
  if (m) return sign(m[2], m[3], m[4]) ?? tie(X, m[1], m[2], m[3])
  m = new RegExp(`^An? (\\w+) day (.+?) ${SIGN} (\\w+) \\(${PART}\\)\\.$`).exec(s)
  if (m) return sign(m[3], m[4], m[5]) ?? tie(m[1], m[2], m[3], m[4])
  m = new RegExp(`^${SIGN} (\\w+) stands for ${PART}, and an? (\\w+) day (.+?) it\\.$`).exec(s)
  if (m) return sign(m[1], m[2], m[3]) ?? tie(m[4], m[5], m[1], m[2])
  m = new RegExp(`^(\\w+) and (\\w+) (.+?), and ${SIGN} (\\w+) stands for ${PART}\\.$`).exec(s)
  if (m)
    return m[2] !== m[5]
      ? `two names: ${s}`
      : (sign(m[4], m[5], m[6]) ?? tie(m[1], m[3], m[4], m[5]))
  m = new RegExp(`^The same (\\w+) and ${SIGN} (\\w+) \\(${PART}\\) (.+?)\\.$`).exec(s)
  if (m) return sign(m[2], m[3], m[4]) ?? tie(m[1], m[5], m[2], m[3])

  // Two of the same animal.
  m =
    new RegExp(`^${SIGN} (\\w+) stands for ${PART}, and two \\2s don’t get along\\.$`).exec(s) ??
    new RegExp(
      `^${SIGN} animal \\(${PART}\\) is an? (\\w+) too, and two \\3s don’t get along\\.$`
    ).exec(s) ??
    new RegExp(
      `^Two (\\w+)s don’t get along(?:, and one of them is|, and|:) ${SIGN} animal (?:is one too )?\\(${PART}\\)\\.$`
    ).exec(s)
  if (m) {
    const w = m.slice(1)
    const of = w.find((x) => x in SIGN_OF)!
    const part = w.find((x) => new RegExp(`^${PART}$`).test(x))!
    const animal = w.find((x) => animalOf(x))!
    return side !== 'leave' || animal !== X ? `wrong twin: ${s}` : sign(of, animal, part)
  }
  m = new RegExp(
    `^An? (\\w+) and ${SIGN} (\\w+) \\(${PART}\\) add up to (\\w+), and your birth chart doesn’t need more \\5\\.$`
  ).exec(s)
  if (m) {
    const [, x, of, y, part, made] = m
    const rel = f.relations.filter((r) => r.natalPillar === SIGN_OF[of][0])
    return (
      sign(of, y, part) ??
      (side === 'leave' &&
      x === X &&
      c.stable &&
      has(made) > 0 &&
      heavyOnes.includes(elementOf(made) as never) &&
      MADE[made].test(pairOf(x, y)) &&
      rel.some((r) => ['지지육합', '반합', '지지삼합'].includes(r.kind))
        ? null
        : `wrong pair: ${s}`)
    )
  }
  // The day's own sign and one of the birth chart are one of the five pairs.
  m =
    /^This day’s (\w+) and (?:your own (\w+)|the (\w+) of your birth (year|month|hour)) are a pair that goes well together in Korean astrology\.$/.exec(
      s
    )
  if (m) {
    const pillar = SIGN_OF[m[4] ?? 'day'][0]
    return side === 'do' &&
      m[1] === E &&
      !unsure.includes(pillar) &&
      ELEMENT_WORD[STEM_ELEMENT[p[pillar]![0]]].en === (m[2] ?? m[3]) &&
      f.relations.some((r) => r.kind === '천간합' && r.natalPillar === pillar)
      ? null
      : `wrong pair of signs: ${s}`
  }

  // Helper animals.
  const helpers = CHEONEUL_GWIIN_MAP[p.day[0]].map((b: string) => ANIMAL[b].en)
  m =
    /^(?:The|Even so, the) (\w+) (?:is|still helps: it’s) one of your two helper animals\.$/.exec(
      s
    ) ?? /^Your birth day comes with two helper animals, and the (\w+) is one\.$/.exec(s)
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
  const kind = side === 'do'
  const slow = here.k === 'easy' && kind
  const means = (): string[] => {
    if (topic === 'friends')
      return kind
        ? [
            `You were born on ${an(O)} day too, and your own element stands for friends.`,
            `${O} is your own element. ${upper(an(O))} day is about people like you: friends.`,
            `Your birthday and this day are both ${O}, and that is good for friends.`,
            'You were born on one too, and your own element stands for friends.',
            ', like the day you were born, and that makes it a day for friends.',
          ]
        : [
            `You were born on ${an(O)} day too. People like you can be friends, and rivals too.`,
            `${O} is your own element. ${upper(an(O))} day is about people like you: friends, and rivals too.`,
            `Your birthday and this day are both ${O}. That brings friends, and rivals too.`,
            ', like the day you were born. That brings friends, and rivals too.',
          ]
    const [w, v] = THEME[topic].slice(kind ? 0 : 2)
    // The known fact must be the one between these two elements.
    const fact = {
      learn: FEEDS[E][0] === O && FEEDS[E][1],
      talk: FEEDS[O][0] === E && FEEDS[O][1],
      duty: HOLDS[E][0] === O && HOLDS[E][1],
      things: HOLDS[O][0] === E && HOLDS[O][1],
    }[topic]
    const role = {
      talk: [
        'You’re the one who gives, so it’s a day for',
        'You’re the one who gives, and that can mean',
      ],
      learn: ['You’re the one who gets, so it’s a day for', 'You take in a lot, and that can mean'],
      duty: [
        'The day sets the rules, so it’s good for',
        'The day sets the rules, and that can mean',
      ],
      things: [
        'You’re the one in charge, so it’s a day for',
        'You’re in charge of it all, and that can mean',
      ],
    }[topic]![kind ? 0 : 1]
    return [
      `For someone born on ${an(O)} day, ${an(E)} day ${kind ? 'is for' : 'can mean'} ${w}.`,
      `You were born on ${an(O)} day, so ${E} ${kind ? 'stands for' : 'can mean'} ${w}.`,
      `With ${O} as your own element, ${E} ${kind ? 'is for' : 'can bring'} ${v}.`,
      `For ${an(O)} birthday, that${kind ? '’s a day for' : ' can mean'} ${w}.`,
      `, and for ${an(O)} birthday that${kind ? '’s a day for' : ' can mean'} ${v}.`,
      ...(fact ? [`${fact}, and ${O} is your own element. ${role} ${v}.`] : []),
      ...(slow
        ? [
            `You were born on ${an(O)} day, so ${E} is good for ${v} even on a slow day.`,
            `The day is slow, but for someone born on ${an(O)} day ${E} is still good for ${w}.`,
            `One good side: with ${O} as your own element, ${E} is for ${v}.`,
          ]
        : []),
    ]
  }
  const unsureOwn =
    unsure.includes('day') &&
    c.natal.pillarAlts.some(
      (a) => a.pillar === 'day' && STEM_ELEMENT[a.alt[0]] !== STEM_ELEMENT[p.day[0]]
    )
  if (means().includes(s)) return unsureOwn ? `unsure birth element: ${s}` : null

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
      list.every((x) => heavyOnes.includes(x as never) && parts.includes(x as never)) &&
      (m[4]
        ? side === 'do' && m[4] === E && helps.includes(e)
        : side === 'leave' && m[5] === E && heavyOnes.includes(e) && has(E) > 0)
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
      list.every((x) => heavyOnes.includes(x as never) && parts.includes(x as never)) &&
      (m[1] === 'Half' ? twice === parts.length : twice > parts.length) &&
      (m[3]
        ? side === 'do' && m[3] === E && helps.includes(e)
        : side === 'leave' && m[4] === E && heavyOnes.includes(e) && has(E) > 0)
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
      has(E) === Number(m[1] ?? 0)
      ? null
      : `wrong count: ${s}`
  m = /^The day brings the (\w+) your birth chart (has little of|doesn’t have)\.$/.exec(s)
  if (m)
    return c.stable &&
      side === 'do' &&
      helps.includes(e) &&
      m[1] === E &&
      has(E) === (m[2] === 'doesn’t have' ? 0 : 1)
      ? null
      : `wrong count: ${s}`
  const second = helps.find((x) => x !== e)
  const good = [
    `${E} is the ${primary === e ? '' : 'second-'}best element for your birth chart.`,
    ...(second
      ? [
          `Of the five elements, ${E} helps you ${primary === e ? 'most' : 'second most'}.`,
          `${E} is one of the two elements that suit you best, next to ${ELEMENT_WORD[second].en}.`,
        ]
      : [`${E} days suit you best, and this is one of them.`]),
  ]
  if (good.includes(s))
    return c.stable && side === 'do' && helps.includes(e) ? null : `wrong help: ${s}`

  if (side === 'leave' && !helps.includes(e) && !unsureOwn) {
    if (
      topic === 'duty' &&
      BEATS[E][0].endsWith(O) &&
      [
        `${BEATS[E][0]}, and you were born on ${an(O)} day.`,
        `${O} is your own element, and ${BEATS[E][1]}.`,
        `You were born on ${an(O)} day, and ${BEATS[E][0]}.`,
      ].includes(s)
    )
      return null
    if (
      topic === 'things' &&
      BEATS[O][0].endsWith(E) &&
      [
        `You were born on ${an(O)} day, and ${BEATS[O][2]} is hard work for ${O}.`,
        `${upper(BEATS[O][2])} is hard work for ${O}, and ${O} is your own element.`,
      ].includes(s)
    )
      return null
    if (
      topic === 'talk' &&
      TAKES[O].includes(E) &&
      [
        `${TAKES[O]}, and you were born on ${an(O)} day. It’s a tiring day for you.`,
        `${O} is your own element, and ${TAKES[O]}. That makes it a tiring day.`,
      ].includes(s)
    )
      return null
    const plenty = `${has(O)} of the ${parts.length} parts of your birth chart are ${O} already.`
    if (c.stable && has(O) >= 3 && topic === 'friends' && s === plenty) return null
    if (c.stable && has(O) >= 3 && topic === 'learn' && s === `${FEEDS[E][1]}, and ${plenty}`)
      return null
    if (
      c.stable &&
      heavyOnes.includes(e) &&
      has(E) > 0 &&
      [
        `Your birth chart has ${E} already and doesn’t need more.`,
        `There’s ${E} in your birth chart already, and more of it doesn’t help.`,
      ].includes(s)
    )
      return null
    const best = helps.map((x) => ELEMENT_WORD[x as keyof typeof ELEMENT_WORD].en).join(' and ')
    if (c.stable && s === `${best} days suit you best, and this is ${an(E)} day.`) return null
  }

  // Only small things: never on the wrong side.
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
          west: c[L].key?.west,
          days: Object.fromEntries(
            c[L].days.map((d) => [
              d.iso,
              {
                k: d.k,
                name: d.acts?.name,
                ...(d.acts?.title ? { title: d.acts.title } : {}),
                mark: d.acts?.mark,
                [d.acts?.lead === 'do' ? '1 do' : '1 leave']: d.acts?.[d.acts.lead],
                [d.acts?.lead === 'do' ? '2 leave' : '2 do']:
                  d.acts?.[d.acts.lead === 'do' ? 'leave' : 'do'],
                table: [d.acts?.own, ...(d.acts?.ties ?? [])].join(' | '),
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
    expect(wrong, wrong.join('\n')).toEqual([])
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

  it('the table of the fold never contradicts the window', () => {
    let named = 0
    const said: Record<string, readonly string[]> = {
      do: ['pair', 'team', 'both'],
      leave: ['opposite', 'bad', 'awkward', 'both'],
    }
    each((c, d, L) => {
      const a = d.acts
      if (!a || L !== 'en') return
      const signs = c.en.key!.signs
      // One word for each of the reader's animals, in the same order.
      expect(a.ties!.length, `${c.b.birthDate} ${d.iso}`).toBe(signs.length)
      expect(signTable(d, c.en.key, 'en').length).toBe(signs.length + (a.own ? 1 : 0))
      const check = (s: string | null | undefined, side: 'do' | 'leave') => {
        for (const [, of] of (s ?? '')
          .matchAll(new RegExp(`${SIGN} \\w+`, 'g'))
          .map((m) => [m[0], m[1]])) {
          if (/add up to|goes well together in/.test(s!)) return
          const at = signs.findIndex((x) => x.at === SIGN_OF[of][0])
          named++
          expect(said[side], `${c.b.birthDate} ${d.iso}: ${a.ties![at]} · ${s}`).toContain(
            a.ties![at]
          )
        }
      }
      check(a.do?.why, 'do')
      check(a.leave?.why, 'leave')
      check(a.mark, sideOf(d.k) ?? 'leave')
      const fold = foldReasons(d)
      expect(new Set(fold.map((r) => r.key)).size).toBe(fold.length)
    })
    expect(named).toBeGreaterThan(600)
  })

  it('a pair that costs the reader something is never called a match in the table', () => {
    let costly = 0
    for (const c of cases)
      for (const d of c.en.days) {
        const f = c.facts.get(d.iso)!
        d.acts?.ties?.forEach((t, i) => {
          const y = ANIMAL[c.natal.pillars[c.en.key!.signs[i].at!]![1]].en
          const x = ANIMAL[f.pillar.branch].en
          const made = Object.keys(MADE).find((m) => MADE[m].test(pairOf(x, y)))
          const against =
            !!made && c.natal.evidence.yongsin.avoid.includes(elementOf(made) as never)
          if (t === 'pair' || t === 'team' || t === 'both') expect(against, d.iso).toBe(false)
          if (t === 'costly') {
            expect(against, d.iso).toBe(true)
            costly++
          }
        })
      }
    expect(costly).toBeGreaterThan(20)
  })

  it('Korean says the same facts: same side, same table, a reason and a title on the same days', () => {
    for (const c of cases)
      for (const [i, d] of c.en.days.entries()) {
        const k = c.ko.days[i].acts
        expect(!!k).toBe(!!d.acts)
        if (!k || !d.acts) continue
        // The lines can part ways on a holiday that only one of the two countries has.
        const facts = (a: NonNullable<typeof k>) => [a.lead, a.ties, !!a.mark, !!a.title, !!a.own]
        expect(facts(k)).toEqual(facts(d.acts))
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

  it('the best day says what puts it before the others whenever that can be counted', () => {
    let best = 0
    let says = 0
    for (const c of cases)
      for (const d of c.en.days) {
        if (d.k !== 'best' || !d.acts?.mark) continue
        best++
        const others = c.en.days.filter((x) => x !== d)
        const close = others.some((x) => d.score - x.score <= 3)
        const tail =
          / (?:No other good day|It wins by a little|\d+ things speak for it|Of all the good days)/.test(
            d.acts.mark
          )
        if (tail) says++
        if (close) expect(tail, `${c.b.birthDate} ${d.iso}`).toBe(true)
        // Its reason is not the reason of another good day, word for word.
        const reason = d.acts.mark.replace(/^.+? day\. /, '')
        expect(others.map((x) => x.acts?.mark?.replace(/^.+? day\. /, ''))).not.toContain(reason)
      }
    expect(best).toBeGreaterThan(20)
    expect(says * 10).toBeGreaterThan(best * 7)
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
        // One sentence, and nothing about the other days: it was wrong as soon as there was only one.
        expect(under).toMatch(/^[^.]+\.$/)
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
        expect(said).not.toMatch(/your projects/)
        if (unsurePillars(c).includes('day')) expect(said).not.toMatch(/close people/)
        if (!c.stable)
          expect(said).not.toMatch(
            /helps you|day helps|balances|evens|suits? you|already|need more|best element/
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
        expect(c.en.days.every((d) => !!d.acts)).toBe(true)
        expect(c.en.key!.signs.some((s) => s.at === 'day')).toBe(true)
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
      const year = c.en.key!.signs.find((s) => s.at === 'year')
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
      expect(said.replace(/is hard work for [A-Z]/g, '')).not.toMatch(
        L === 'en' ? /\bwork\b|\bboss\b|coworker|\bjob\b|laptop/i : /일터|업무|상사|동료|출근|회사/
      )
      expect(c[L].key!.signs.map((s) => s.part)).not.toContain(L === 'en' ? 'Work' : '일')
    })
    expect(seen).toBeGreaterThan(100)
  })

  it('they, them and their stand for somebody the same line has named', () => {
    const NAMED =
      /\b(?:somebody|someone|person|friend|coworker|relative|parent|neighbor|roommate|partner|brother|sister|cousin|child|kid|teacher|boss|classmate|couple|people)\b/i
    for (const [en] of [...rows(DO_LINES), ...rows(LEAVE_LINES), ...rows(BEST_LINES)]) {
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

  it('every line keeps the rules of the page (EN and KO)', () => {
    const lines = [...rows(DO_LINES), ...rows(LEAVE_LINES), ...rows(BEST_LINES)]
    for (const [en, ko] of lines) {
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
