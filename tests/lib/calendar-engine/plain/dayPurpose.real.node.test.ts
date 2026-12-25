/**
 * "What do you need a day for?" (dayPurpose) with the real engine, made-up people only.
 *
 * A second reader below knows nothing of the rules of the module. It takes the finished sentences and proves
 * them from dayFacts and the birth pillars, and it holds every date against the words of its day window:
 *  - never a day to take it easy, never a day whose window says the opposite, never a line to leave that
 *    argues with the thing (contradictions: none);
 *  - the reason is true: the animal, the element and the helper animals of that day, the place of the planet;
 *  - both languages name the same days (but for the days off of each country);
 *  - different things do not give the same dates: most people get five or six different first days.
 *
 * @vitest-environment node
 */
import { beforeAll, expect, it, vi } from 'vitest'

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
const { DATES } = await import('@/lib/calendar-engine/plain/dayPurpose')
const { SPEAKS_UP } = await import('@/lib/calendar-engine/plain/dayActWords')
const { CHEONEUL_GWIIN_MAP } = await import('@/lib/saju/constants')

type PlainMonth = ReturnType<typeof plainMonthFromAssembled>
type Lang = 'en' | 'ko'
type Pillar = 'year' | 'month' | 'day' | 'time'

const NOW = new Date('2026-12-24T18:00:00Z')
const birth = (
  birthDate: string,
  birthTime: string,
  gender: 'male' | 'female',
  birthTimeUnknown = false
) => ({
  birthDate,
  birthTime,
  gender,
  latitude: 41.8781,
  longitude: -87.6298,
  timeZone: 'America/Chicago',
  birthTimeUnknown,
})
const BIRTHS = [
  birth('1994-03-12', '14:20', 'female'),
  birth('1979-12-30', '23:40', 'male'),
  birth('2000-07-21', '08:05', 'male'),
  birth('1966-02-04', '03:10', 'female'),
  birth('1991-10-06', '06:15', 'male'),
  birth('2010-05-17', '17:30', 'female'),
  birth('1988-11-03', '12:00', 'male', true),
  birth('2003-01-27', '12:00', 'female', true),
]
const MONTHS = ['2027-01', '2026-12']

interface Case {
  b: (typeof BIRTHS)[number]
  ym: string
  en: PlainMonth
  ko: PlainMonth
  facts: Map<string, NonNullable<Awaited<ReturnType<typeof buildCalendar>>[number]['dayFacts']>>
  natal: ReturnType<typeof plainNatalOf>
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
      balanceStable: balanceStableFor(b, b.birthTimeUnknown),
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
  }
}

const animalOf = (word: string) => Object.keys(ANIMAL).find((b) => ANIMAL[b].en === word)
const elementOf = (word: string) =>
  Object.keys(ELEMENT_WORD).find((e) => ELEMENT_WORD[e as keyof typeof ELEMENT_WORD].en === word)
const PILLAR: Readonly<Record<string, Pillar>> = {
  year: 'year',
  month: 'month',
  day: 'day',
  hour: 'time',
}
/** The birth sign (and the birth planet) a thing may be about. Asking a friend for a favor is about the helper animals. */
const ABOUT: Readonly<Record<string, readonly [sign: string | null, planet: string | null]>> = {
  date: ['day', 'Venus'],
  friend: ['day', 'Venus'],
  talk: [null, 'Mercury'],
  ask: [null, 'Jupiter'],
  interview: ['month', null],
  school: ['month', null],
  family: ['year', 'Moon'],
  start: ['hour', 'Mars'], // The birth Mars (drive) only where the house has nothing.
  sport: [null, 'Mars'],
  travel: [null, null],
}
/** The house of a thing, as the page calls it. */
const HOUSE: Readonly<Record<string, string>> = {
  interview: 'work',
  school: 'school',
  start: 'making things',
  travel: 'short trips',
}
/** Written down by hand: where an element is strongest and weakest, and the animal of movement. */
const STRONG: Readonly<Record<string, string>> = {
  Wood: '寅卯',
  Fire: '巳午',
  Earth: '巳午',
  Metal: '申酉',
  Water: '亥子',
}
const WEAK: Readonly<Record<string, string>> = {
  Wood: '申酉',
  Fire: '亥子',
  Earth: '亥子',
  Metal: '寅卯',
  Water: '巳午',
}
const MOVES: ReadonlyArray<readonly [births: string, animal: string]> = [
  ['申子辰', '寅'],
  ['寅午戌', '申'],
  ['巳酉丑', '亥'],
  ['亥卯未', '巳'],
]
const TIES: Readonly<Record<string, readonly [good: boolean, kinds: readonly string[]]>> = {
  'a close match for': [true, ['지지육합']],
  'a good match for': [true, ['반합', '지지삼합']],
  'the opposite of': [false, ['지지충']],
  'a bad match for': [false, ['원진']],
  'not a good match for': [false, ['지지형', '지지해', '지지파']],
}

/** Proves one reason. Returns what kind it was, and whether it speaks for the thing. */
function prove(c: Case, id: string, iso: string, said: string): { kind: string; good: boolean } {
  const f = c.facts.get(iso)!
  const [sign, planet] = ABOUT[id]
  const pillars = c.natal.pillars as Partial<Record<Pillar, string>>
  let m =
    /^It’s the day of the (\w+), (an? \w+ match for|not a good match for|the opposite of) your birth-(\w+) (\w+) \(([\w ]+)\)\.$/.exec(
      said
    )
  if (m) {
    const [, x, tie, p, y] = m
    expect(p, said).toBe(sign)
    expect(animalOf(x), said).toBe(f.pillar.branch)
    expect(animalOf(y), said).toBe(pillars[PILLAR[p]]?.[1])
    const [good, kinds] = TIES[tie]
    expect(
      f.relations.some((r) => r.natalPillar === PILLAR[p] && kinds.includes(r.kind)),
      `${iso} ${said}`
    ).toBe(true)
    return { kind: 'animal', good }
  }
  m = /^It’s the day of the (\w+), and yours is .*$/.exec(said) ?? /^Two (\w+)s? .*$/.exec(said)
  if (/clash/.test(said)) {
    expect(sign && pillars[PILLAR[sign]]?.[1], said).toBe(f.pillar.branch)
    return { kind: 'animal', good: false }
  }
  m =
    /^People are more likely to help: it’s the day of the (\w+), one of your two helper animals\.$/.exec(
      said
    )
  if (m) {
    expect(id).toBe('ask')
    expect(animalOf(m[1])).toBe(f.pillar.branch)
    expect(CHEONEUL_GWIIN_MAP[pillars.day![0]]).toContain(f.pillar.branch)
    return { kind: 'helper', good: true }
  }
  m = /^It’s (easier|easy) to .+: it’s an? (\w+) day, and you’re (\w+)( too)?\.$/.exec(said)
  if (m) {
    expect(elementOf(m[2]), said).toBe(STEM_ELEMENT[f.pillar.stem])
    expect(elementOf(m[3]), said).toBe(STEM_ELEMENT[pillars.day![0]])
    expect(!!m[4]).toBe(m[2] === m[3])
    return { kind: 'element', good: m[1] === 'easier' }
  }
  m = /^(?:The )?(\w+) is in a good spot for your birth (\w+) \([\w ]+\)\.$/.exec(said)
  if (m) {
    expect([id, m[2]], said).toEqual(['start', planet])
    const day = c.en.days.find((d) => d.iso === iso)!
    const exact = f.contacts.some((k) => k.body === m![1] && k.target === planet && k.polarity > 0)
    const counted = day.ev!.groups.some(
      (g) => new RegExp(`^astro:${m![1]} \\S ${planet}$`, 'u').test(g.key) && g.lift > g.pull
    )
    expect(exact || counted, `${iso} ${said}`).toBe(true)
    return { kind: 'planet', good: true }
  }
  m =
    /^It’s an? (\w+) day, one of the two animals where your own element \((\w+)\) is (strongest|weakest)\.$/.exec(
      said
    )
  if (m) {
    expect(id).toBe('sport')
    expect(animalOf(m[1])).toBe(f.pillar.branch)
    expect(elementOf(m[2]), said).toBe(STEM_ELEMENT[pillars.day![0]])
    expect((m[3] === 'strongest' ? STRONG : WEAK)[m[2]], said).toContain(f.pillar.branch)
    return { kind: 'stage', good: m[3] === 'strongest' }
  }
  m =
    /^It’s an? (\w+) day\. For someone born on an? (\w+) day, the (\w+) stands for being on the move\.$/.exec(
      said
    )
  if (m) {
    expect(id).toBe('travel')
    expect([m[1], animalOf(m[1])]).toEqual([m[3], f.pillar.branch])
    expect(animalOf(m[2])).toBe(pillars.day![1])
    expect(MOVES.find(([births]) => births.includes(pillars.day![1]))![1]).toBe(f.pillar.branch)
    return { kind: 'moves', good: true }
  }
  m =
    /^(?:The )?(\w+) (?:is in your house of ([\w ]+) and )?(makes a good angle to|meets) (?:your birth (\w+) \((in charge of )?([\w ]+)\)|(?:the )?(\w+) in your birth chart)(?: at [\d:]+ [ap]m| \([\d:]+ [ap]m\))?\.$/.exec(
      said
    )
  if (m) {
    const [, body, inside, how, named, ruler, word, inChart] = m
    const [target, of] = [named ?? inChart, ruler ? word : undefined]
    const aspects = how === 'meets' ? ['conjunction'] : ['trine', 'sextile']
    const there = f.contacts.some(
      (k) => k.body === body && k.target === target && aspects.includes(k.aspect)
    )
    // Without a birth time the angles hold for a range of hours (daySky.ts), not for noon.
    if (!c.b.birthTimeUnknown) expect(there, `${iso} ${said}`).toBe(true)
    if (inside ?? of) {
      expect(inside ?? of, said).toBe(HOUSE[id])
      expect(!!inside, said).toBe(!!inChart)
      if (inside) expect(body, said).toBe('Moon')
    } else expect(target, said).toBe(planet)
    return { kind: 'house', good: true }
  }
  expect(/^It’s a(?:n old)? /.test(said), said).toBe(true)
  return { kind: 'named', good: false }
}

/** What the window of a day says against (or for) a birth sign. */
const against = (mark: string, sign: string) =>
  new RegExp(
    `(?:the opposite of|a bad match for|not a good match for|clashes with) your birth-${sign} `
  ).test(mark)

/** The name of a day that is the same thing: 'Best day for a date', 'Okay day for family'. */
const NAME: Readonly<Record<string, RegExp>> = {
  date: / for a date$/,
  friend: / for a close friend$/,
  talk: / for a talk$/,
  ask: / to ask a favor$/,
  interview: / for work$/,
  school: / for school$/,
  family: / for family$/,
  start: / to make something$/,
  sport: / for exercise$/,
  travel: / for a trip$/,
}
/** A day for a talk is no day for a hard one, unless its line asks for that. */
const namedFor = (day: PlainMonth['days'][number], id: string): boolean =>
  !!NAME[id]?.test(day.acts?.title ?? '') &&
  (id !== 'talk' || SPEAKS_UP.has(day.acts!.do?.text ?? ''))
const marked = (day: PlainMonth['days'][number]) => day.k === 'good' || day.k === 'best'

/** Births whose late December was wrong: the list said "no day left" while the calendar named one. */
const WINTER = [
  { ...birth('1980-01-09', '09:24', 'female'), timeZone: 'America/Denver' },
  birth('1981-11-11', '12:00', 'male', true),
  { ...birth('1991-08-17', '06:40', 'female'), timeZone: 'America/Denver' },
  birth('1969-06-03', '21:10', 'male'),
  birth('2009-09-20', '10:30', 'male'),
]

describeRealEphemeris('what do you need a day for, on the real engine', () => {
  const cases: Case[] = []
  const winter: Case[] = []
  beforeAll(async () => {
    for (const [i, b] of BIRTHS.entries()) cases.push(await build(b, MONTHS[i % 2]))
    for (const b of WINTER) for (const ym of ['2026-12', '2027-01']) winter.push(await build(b, ym))
  }, 180_000)

  it('every date holds against its own window, and every reason is true', () => {
    let n = 0
    const kinds = new Set<string>()
    for (const c of cases) {
      for (const p of c.en.purposes!) {
        // Without a birth time there may be no trip at all, and the page says what would help.
        if (!p.empty)
          expect(p.days.length + p.not.length, `${c.b.birthDate} ${p.id}`).toBeGreaterThan(0)
        for (const [list, good] of [
          [p.days, true],
          [p.not, false],
        ] as const)
          for (const x of list) {
            const day = c.en.days[x.d - 1]
            const where = `${c.b.birthDate} ${day.iso} ${p.id}: ${x.why}`
            // A day named for the thing may stand on the list for the reason of its name: the same sentence as
            // on its own page, proven there (dayKindPick.real.node.test.ts).
            const { basis, sajuWhy, skyWhy } = day.acts!
            const name = (basis === 'sky' ? skyWhy : sajuWhy)!.replace(/^[^:]+: (.)/, (_, a) =>
              a.toUpperCase()
            )
            if (good && namedFor(day, p.id) && x.why === name) continue
            const seen = prove(c, p.id, day.iso, x.why)
            expect(seen.good, where).toBe(good)
            kinds.add(seen.kind)
            n++
            const [sign] = ABOUT[p.id]
            const mark = day.acts?.mark ?? ''
            if (good) {
              expect(day.k, where).not.toBe('easy')
              if (sign) expect(against(mark, sign), `${where} | ${mark}`).toBe(false)
              if (x.more) {
                expect(x.more, where).toMatch(/^In Western astrology: /)
                const sky = x.more.replace(/^In Western astrology: (\w)/, (_, a) => a.toUpperCase())
                expect(['planet', 'house'], where).toContain(prove(c, p.id, day.iso, sky).kind)
              }
            } else {
              expect(['good', 'best'], where).not.toContain(day.k)
              expect(
                p.days.map((o) => o.d),
                where
              ).not.toContain(x.d)
            }
          }
      }
    }
    expect(n).toBeGreaterThan(200)
    for (const k of ['animal', 'helper', 'element', 'planet', 'stage', 'moves', 'house'])
      expect(kinds).toContain(k)
  })

  it('a line to leave never argues with the thing', () => {
    // Written down by hand from the tables, not taken from the module.
    const NOT: Readonly<Record<string, RegExp>> = {
      date: /love|cancel|big talk|^Don’t go /i,
      friend: /cancel|big talk|^Don’t go /i,
      talk: /argue|big talk|advice|bring up|say “|reply/i,
      ask: /at work|boss|coworker|ask five people/i,
      interview: /at work|boss|coworker|raise your hand/i,
      school: /at school|class|raise your hand/i,
      family: /famil|relative|home|^Don’t go /i,
      start: /one more job|one more thing|a second project|new deadline/i,
      sport: /workout|gym|run |stairs/i,
      travel: /trip|drive|train/i,
    }
    for (const c of cases)
      for (const p of c.en.purposes!)
        for (const x of p.days) {
          const day = c.en.days[x.d - 1]
          // Unless the window itself names the day for the thing: 'Best day to ask a favor'.
          if (namedFor(day, p.id)) continue
          const leave = day.acts?.leave?.text ?? ''
          expect(NOT[p.id].test(leave), `${c.b.birthDate} ${x.d} ${p.id}: ${leave}`).toBe(false)
        }
  })

  it('never gives another answer than the star: "Best day for a date" is the first pick for a first date', () => {
    let n = 0
    for (const c of [...cases, ...winter])
      for (const p of c.en.purposes!) {
        const best = c.en.days.find((d) => d.k === 'best' && namedFor(d, p.id))
        if (!best) continue
        n++
        expect(p.days[0]?.d, `${c.b.birthDate} ${p.id} ${best.acts!.title}`).toBe(best.d)
      }
    expect(n).toBeGreaterThan(3)
  })

  it('a day the calendar names for a thing is on its list, seen from every day of the month', () => {
    let n = 0
    for (const c of [...cases, ...winter])
      for (const p of c.en.purposes!)
        for (const day of c.en.days.filter((d) => namedFor(d, p.id))) {
          n++
          const where = `${c.b.birthDate} ${day.iso} ${day.acts!.title} | ${p.label}`
          // "No pick left" is never said while the calendar still has such a day.
          expect(p.days.filter((x) => x.d >= day.d).length, where).toBeGreaterThan(0)
          if (marked(day))
            expect(
              p.days.map((x) => x.d),
              where
            ).toContain(day.d)
        }
    expect(n).toBeGreaterThan(120)
  })

  it('never says "no pick left" while the window of a day to come names the thing', () => {
    // The two other places of a window that name a thing: the second line of Western astrology, and the three
    // things of a talk day. Written down by hand.
    const ALSO: Readonly<Record<string, RegExp>> = {
      date: /good day for a date \(/,
      friend: /good day for seeing a close friend \(/,
      talk: /good day for a talk \(/,
      ask: /good day for asking a favor \(/,
      interview: /good day for work \(/,
      school: /good day for school \(/,
      family: /good day for family time \(/,
      start: /good day for making something \(/,
      sport: /good day for exercise \(/,
      travel: /good day for a trip \(/,
    }
    const HARD = [
      'saying sorry',
      'telling somebody what bothered you',
      'saying no',
      'a call you put off',
    ]
    const found = { also: 0, hard: 0 }
    for (const c of [...cases, ...winter])
      for (const p of c.en.purposes!)
        for (const day of c.en.days) {
          const { kind, side, words = [], skyExtra = '' } = day.acts!
          const also = ALSO[p.id].test(skyExtra)
          const hard =
            p.id === 'talk' &&
            kind === 'talk' &&
            side === 'do' &&
            HARD.some((w) => words.includes(w))
          if (!also && !hard) continue
          found.also += +also
          found.hard += +hard
          const where = `${c.b.birthDate} ${day.iso} ${p.id}: ${day.acts!.title} | ${words} | ${skyExtra}`
          expect(p.days.filter((x) => x.d >= day.d).length, where).toBeGreaterThan(0)
        }
    expect(found.also).toBeGreaterThan(60)
    expect(found.hard).toBeGreaterThan(3)
  })

  it('Western astrology on a list never says what the window of that day denies', () => {
    let n = 0
    for (const c of [...cases, ...winter])
      for (const p of c.en.purposes!)
        for (const x of p.days) {
          const { kind, skyState, skyWhy } = c.en.days[x.d - 1].acts!
          const west = [x.why, x.more ?? ''].filter((s) =>
            /your birth [A-Z]\w+ \(|birth chart/.test(s)
          )
          if (kind !== p.kind || !west.length) continue
          n++
          // 'the Moon is in a good spot for your birth Venus' over 'the only angle was at 2:08 am'.
          expect(skyState, `${c.b.birthDate} ${x.d} ${p.id}: ${west} | ${skyWhy}`).toBe('help')
        }
    expect(n).toBeGreaterThan(40)
  })

  it('late December: the holidays are on the list when the calendar names them', () => {
    const left = (c: Case, id: string, from: number) =>
      c.en
        .purposes!.find((p) => p.id === id)!
        .days.filter((x) => x.d >= from)
        .map((x) => x.d)
    const of = (date: string) => winter.find((c) => c.b.birthDate === date && c.ym === '2026-12')!
    // Dec 31 is 'Good day to ask a favor', Dec 25 is 'Okay day for a close friend': nobody hears "no pick left for
    // this in December".
    expect(of('1981-11-11').en.days[30].acts?.title).toBe('Good day to ask a favor')
    expect(left(of('1981-11-11'), 'ask', 25)).toContain(31)
    expect(of('2009-09-20').en.days[24].acts?.title).toBe('Okay day for a close friend')
    expect(left(of('2009-09-20'), 'friend', 24)).toContain(25)
    // Christmas Day is no day for a hard talk, so its window does not ask for one either.
    for (const c of winter.filter((x) => x.ym === '2026-12'))
      for (const d of [24, 25, 31]) {
        const day = c.en.days[d - 1]
        expect(SPEAKS_UP.has(day.acts?.do?.text ?? ''), `${c.b.birthDate} ${day.iso}`).toBe(false)
      }
  })

  it('a day with a sun or the star comes before a day without one', () => {
    for (const c of [...cases, ...winter])
      for (const p of c.en.purposes!) {
        const marks = p.days.map((x) => marked(c.en.days[x.d - 1]))
        const from = marks.indexOf(false)
        if (from >= 0)
          expect(marks.slice(from), `${c.b.birthDate} ${c.ym} ${p.id}`).not.toContain(true)
      }
  })

  it('the reason to pick a day is never what the window lists as slowing it', () => {
    let n = 0
    for (const c of [...cases, ...winter])
      for (const day of c.en.days) {
        const stem = day.ev?.groups.find((g) => g.key === 'stem')
        if (!stem || stem.lift - stem.pull > -1) continue
        n++
        const said = [
          day.acts?.do?.why ?? '',
          ...c.en.purposes!.flatMap((p) => p.days.filter((x) => x.d === day.d).map((x) => x.why)),
        ].join(' ')
        // 'It’s easier to be clear with people: it’s a Wood day' beside 'Wood day … slows somewhat'.
        expect(said, `${c.b.birthDate} ${day.iso}`).not.toMatch(
          /(?:easier|easy to be|better|stick|get you|feels good|learn a lot|goes well|less of a pain|than usual)[^.]*(?: day, and you’re| on an? \w+ day| when the day)/
        )
      }
    expect(n).toBeGreaterThan(40)
  })

  it('names the same days in both languages, with no letters of the other one', () => {
    for (const c of cases) {
      // Days off are not the same in Korea and in the US, and work, family and a trip look at them.
      const days = (m: PlainMonth) =>
        m
          .purposes!.filter((p) => !['interview', 'school', 'family', 'travel'].includes(p.id))
          .map((p) => [p.id, p.days.map((x) => x.d), p.not.map((x) => x.d)])
      // American schools are closed from Christmas to New Year: for a teen those days have lines of a day off.
      if (!(c.b.birthDate.startsWith('2010') && c.ym === '2026-12'))
        expect(days(c.ko)).toEqual(days(c.en))
      const text = (m: PlainMonth) =>
        m
          .purposes!.flatMap((p) => [
            p.label,
            p.hint,
            p.empty,
            ...[...p.days, ...p.not].flatMap((x) => [x.why, x.again, x.more]),
          ])
          .filter((s): s is string => !!s)
      for (const s of text(c.en)) {
        expect(s).not.toMatch(/[가-힣]|!|\bmoney\b|\bluck/)
        // The name of the thing is the one place for this word: no sentence promises a trip or speaks against one.
        if (s !== 'Travel') expect(honestyViolations(s), s).toEqual([])
      }
      for (const s of text(c.ko)) expect(s).toMatch(/^[^A-Za-z]+$/)
    }
  })

  it('a day that is good for a thing, by its name or by the table, is never the one to stay away from', () => {
    let n = 0
    for (const c of [...cases, ...winter])
      for (const p of c.en.purposes!)
        for (const x of p.not) {
          n++
          const { kind, side, title } = c.en.days[x.d - 1].acts!
          expect(side === 'do' && kind === p.kind, `${c.b.birthDate} ${p.id} ${x.d} ${title}`).toBe(
            false
          )
        }
    expect(n).toBeGreaterThan(100)
  })

  it('gives different things different days', () => {
    let first = 0
    let same = 0
    let pairs = 0
    for (const c of cases) {
      const tops = c.en.purposes!.filter((p) => p.days.length).map((p) => p.days.slice(0, DATES))
      first += new Set(tops.map((t) => t[0].d)).size / tops.length
      tops.forEach((a, i) =>
        tops.slice(i + 1).forEach((b) => {
          pairs++
          if (a.map((x) => x.d).join() === b.map((x) => x.d).join()) same++
        })
      )
    }
    expect(first / cases.length).toBeGreaterThan(0.7)
    expect(same / pairs).toBeLessThan(0.05)
  })

  it('under 19: no date and no job, and without a birth time nothing about the birth hour', () => {
    const teen = cases.find((c) => c.b.birthDate.startsWith('2010'))!
    expect(teen.en.purposes!.map((p) => p.id)).toEqual([
      'friend',
      'talk',
      'ask',
      'school',
      'family',
      'start',
      'sport',
      'travel',
    ])
    const read = (key: string, value: unknown) => (key === 'kind' ? undefined : value)
    expect(JSON.stringify(teen.en.purposes, read)).not.toMatch(/\blove\b|\bdate\b|\bjob\b|\(work\)/)
    for (const c of cases.filter((x) => x.b.birthTimeUnknown))
      expect(JSON.stringify(c.en.purposes)).not.toMatch(/birth-hour|birth Moon/)
  })
})
