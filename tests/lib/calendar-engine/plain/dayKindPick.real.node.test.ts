/**
 * The kind every day gets (dayKindPick), with the real engine and made-up people only.
 *
 *  - fixed days of 2027, each checked by hand against an ephemeris and the saju tables: the kind, and that the
 *    two lines name the reason, the planet and the minute the picker used;
 *  - whole months: the limits, the marks, and nothing that is said to be there when it is not;
 *  - the same month twice, with another clock, in both languages.
 *
 * @vitest-environment node
 */
import { it, expect, vi, beforeAll } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
const { buildCalendar } = await import('@/lib/calendar-engine/index')
const { assembleMonthTiers } = await import('@/app/calendar/assembleTiers')
const { plainMonthFromAssembled, plainNatalOf, balanceStableFor } =
  await import('@/app/calendar/plainMonthServer')

const { LINES } = await import('@/lib/calendar-engine/plain/dayActLines')

/** 'do text' or 'leave text', in both languages → the kind it stands under. */
const KIND_OF = new Map(
  Object.entries(LINES).flatMap(([kind, sets]) =>
    Object.entries(sets).flatMap(([set, parts]) =>
      (Object.values(parts).flat() as readonly (readonly string[])[]).flatMap((row) =>
        [row[0], row[1]].map((t) => [`${set === 'leave' ? 'leave' : 'do'} ${t}`, kind] as const)
      )
    )
  )
)

type PlainMonth = ReturnType<typeof plainMonthFromAssembled>
type Lang = 'en' | 'ko'

const NOW = new Date('2026-12-27T18:00:00Z')
const CITY = {
  portland: [45.5152, -122.6784, 'America/Los_Angeles'],
  denver: [39.7392, -104.9903, 'America/Denver'],
  chicago: [41.8781, -87.6298, 'America/Chicago'],
  atlanta: [33.749, -84.388, 'America/New_York'],
} as const
/** Made-up births. null: the time is unknown. y1 and qy are under 19 in 2027. */
const PEOPLE: Readonly<
  Record<string, readonly [string, string | null, keyof typeof CITY, 'male' | 'female']>
> = {
  k1: ['1996-10-22', '11:20', 'chicago', 'female'],
  k2: ['1993-11-07', '11:20', 'portland', 'female'],
  k4: ['1996-12-21', '01:10', 'portland', 'female'],
  k5: ['1993-01-17', '20:10', 'denver', 'female'],
  m2: ['1971-03-26', '22:45', 'chicago', 'male'],
  n1: ['1994-08-22', null, 'atlanta', 'female'],
  y1: ['2010-03-09', '14:30', 'chicago', 'male'],
  q0: ['1986-02-04', null, 'chicago', 'male'],
  q1: ['1949-11-28', '03:40', 'portland', 'female'],
  q2: ['1963-02-19', '12:30', 'atlanta', 'male'],
  q3: ['1967-10-08', '19:55', 'denver', 'female'],
  q4: ['1975-06-21', '08:10', 'chicago', 'female'],
  q7: ['1990-08-05', '10:50', 'chicago', 'male'],
  q9: ['2004-07-24', '05:20', 'atlanta', 'male'],
  qy: ['2009-12-02', null, 'atlanta', 'female'],
}

async function build(id: string, ym: string, now = NOW): Promise<Record<Lang, PlainMonth>> {
  const [birthDate, birthTime, city, gender] = PEOPLE[id]
  const [latitude, longitude, timeZone] = CITY[city]
  const [y, m] = ym.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const unknown = birthTime === null
  const b = {
    birthDate,
    birthTime: birthTime ?? '12:00',
    gender,
    latitude,
    longitude,
    timeZone,
    birthTimeUnknown: unknown,
  }
  const natal = await buildNatalContext({ ...b, now })
  const cells = await buildCalendar(
    natal,
    { start: `${ym}-01T00:00:00.000Z`, end: `${ym}-${last}T23:59:59.999Z`, granularity: 'day' },
    { includeEvidence: false }
  )
  const pn = plainNatalOf(natal, b, unknown)
  const month = async (lang: Lang) => {
    const a = await assembleMonthTiers({
      natal,
      cells,
      lang,
      birthYear: Number(birthDate.slice(0, 4)),
      targetYear: y,
      targetMonth: m,
      targetDay: 1,
      targetDayIso: `${ym}-01`,
      sex: gender === 'male' ? '남' : '여',
      birthDisplay: '',
      whoBirthLine: '',
      place: '',
      focusDayCell: null,
      now,
      scope: 'month',
    })
    return plainMonthFromAssembled({
      locale: lang,
      month: a.month!,
      cells,
      dayMasterStem: a.user.ilgan.hanja,
      timeZone,
      timeUnknown: unknown,
      balanceStable: balanceStableFor(b, unknown),
      natal: pn,
    })
  }
  return { en: await month('en'), ko: await month('ko') }
}

/** 'it’s a Water day, and you’re Wood.' */
const ELEMENT = /it’s an? \w+ day,? (?:and|like) /
/** Person, day of 2027, kind, side, word of the sky, and what the two English lines must say. */
const FIXED: ReadonlyArray<
  readonly [string, string, string, 'do' | 'leave', string, RegExp, RegExp]
> = [
  ['k1', '01-05', 'talk', 'do', 'help', ELEMENT, /birth Mercury .*12:22 pm/],
  ['k1', '01-11', 'travel', 'do', 'none', /being on the move/, /nothing for or against/],
  ['k1', '01-12', 'favor', 'do', 'night', /help/, /was at 3:12 am, too early/],
  ['k1', '01-14', 'favor', 'do', 'touch', /help/, /hard angle to your birth Jupiter .*12:47 pm/],
  ['k1', '02-04', 'travel', 'do', 'short', /on the move/, /short trips for only part of the day/],
  [
    'k1',
    '02-16',
    'study',
    'do',
    'help',
    /reading and writing/,
    /birth Sun \(in charge of learning\) at 11:53 am/,
  ],
  ['k1', '02-20', 'study', 'do', 'help', ELEMENT, /birth Sun \(in charge of learning\) at 1:15 pm/],
  ['k1', '02-23', 'date', 'do', 'none', /a close match/, /nothing for or against/],
  ['k1', '04-17', 'travel', 'do', 'none', /on the move/, /nothing for or against/],
  // The only angle the Moon makes from that house is to the rising point, and everybody gets that one.
  ['k2', '01-11', 'travel', 'do', 'place', /on the move/, /That alone is not a reason/],
  ['k2', '01-18', 'chores', 'do', 'place', ELEMENT, /house of chores\. That alone/],
  ['k4', '01-09', 'paper', 'do', 'none', ELEMENT, /nothing for or against/],
  [
    'k5',
    '01-05',
    'study',
    'do',
    'help',
    /reading and writing/,
    /Sun .*birth Venus \(in charge of learning\) at 9:24 am/,
  ],
  // Nobody born on a Tiger, Monkey, Snake or Pig day can get a trip from saju.
  [
    'm2',
    '01-07',
    'travel',
    'do',
    'help',
    /nothing on this/,
    /birth Saturn \(in charge of short trips\) at 7:17 pm/,
  ],
  ['m2', '01-20', 'study', 'do', 'against', ELEMENT, /12:41 pm.*We went with Korean/],
  ['m2', '03-23', 'friends', 'do', 'mixed', ELEMENT, /good and hard angles/],
  ['n1', '01-05', 'project', 'do', 'unknown', /Without your birth time, we used/, /without your/],
  // The Rooster is this birthday's charm animal and in 형 with the birth day: no date.
  ['q0', '01-09', 'favor', 'do', 'none', /help/, /nothing for or against/],
  [
    'q2',
    '01-04',
    'friends',
    'do',
    'help',
    ELEMENT,
    /birth Mars \(in charge of friends\) at 10:35 am/,
  ],
  // The travel animal clashes with the birth day: no trip.
  ['q2', '02-01', 'study', 'do', 'night', ELEMENT, /5:44 am, too early/],
  ['q3', '01-14', 'study', 'do', 'touch', ELEMENT, /meets your birth Saturn .*6:23 am/],
  ['q3', '03-16', 'date', 'do', 'night', /stands for charm/, /1:19 am/],
  ['q4', '01-04', 'favor', 'do', 'none', /help/, /nothing for or against/],
  ['q7', '01-12', 'date', 'do', 'help', /stands for charm/, /birth Venus \(love\) at 7:52 pm/],
  ['q9', '01-23', 'sport', 'do', 'help', /strongest/, /meets your birth Mars .*10:20 am/],
  [
    'q9',
    '02-16',
    'travel',
    'do',
    'help',
    /on the move/,
    /birth Mercury \(in charge of short trips\) at 11:34 am/,
  ],
  [
    'y1',
    '01-06',
    'work',
    'leave',
    'against',
    /opposite/,
    /hard angle to your birth Venus \(in charge of school\) at 9:10/,
  ],
  [
    'q1',
    '05-17',
    'travel',
    'do',
    'touch',
    /on the move/,
    /birth Jupiter \(in charge of .* trips\) at 8:45 pm/,
  ],
  ['k4', '06-06', 'rest', 'do', 'touch', /stands for rest/, /don’t count/],
  ['y1', '06-12', 'rest', 'do', 'touch', /stands for rest/, /don’t count/],
]
/** Person, day of 2027, and a kind it must not get. */
const NEVER: ReadonlyArray<readonly [string, string, string, string]> = [
  [
    'k2',
    '01-11',
    'study',
    '문창 on a day whose element is hard for this reader: saju says neither',
  ],
  ['k4', '01-09', 'sport', 'the strongest animal carries a hard element'],
  ['qy', '01-03', 'date', '도화 speaks of love: not under 19'],
  ['n1', '05-09', 'sport', 'the mark calls the Moon a bad spot for the birth Mars'],
  [
    'qy',
    '01-31',
    'friends',
    'under 19, and the day is against the birth-day animal (close friends)',
  ],
  ['qy', '02-19', 'study', 'under 19, and the day is against the birth-month animal (school)'],
]

describeRealEphemeris('the kind of a day, with the real engine', () => {
  const months = new Map<string, Record<Lang, PlainMonth>>()
  const need = [
    ...new Set([
      ...FIXED.map(([p, d]) => `${p} 2027-${d.slice(0, 2)}`),
      ...NEVER.map(([p, d]) => `${p} 2027-${d.slice(0, 2)}`),
      ...Array.from({ length: 12 }, (_, i) => `qy 2027-${String(i + 1).padStart(2, '0')}`),
    ]),
  ]
  const day = (p: string, d: string, L: Lang = 'en') =>
    months.get(`${p} 2027-${d.slice(0, 2)}`)![L].days.find((x) => x.iso === `2027-${d}`)!

  beforeAll(async () => {
    for (const key of need) {
      const [p, ym] = key.split(' ')
      months.set(key, await build(p, ym))
    }
  }, 240_000)

  it.each(FIXED)('%s on %s: %s', (p, d, kind, side, word, saju, sky) => {
    const a = day(p, d).acts!
    expect({ kind: a.kind, side: a.side, word: a.skyState }).toEqual({ kind, side, word })
    expect(a.sajuWhy).toMatch(/^Korean astrology \(saju\): /)
    expect(a.sajuWhy).toMatch(saju)
    expect(a.skyWhy).toMatch(/^Western astrology: /)
    expect(a.skyWhy).toMatch(sky)
  })
  it.each(NEVER)('%s on %s is not %s (%s)', (p, d, kind) => {
    expect(day(p, d).acts!.kind).not.toBe(kind)
  })
  it('names another thing Western astrology speaks for, only when it has no reason for the kind', () => {
    expect(day('k1', '04-17').acts!.skyExtra).toBe(
      'By Western astrology it is also a good day for seeing friends (Moon and Venus, 9:10 pm).'
    )
    expect(day('k2', '01-18').acts!.skyExtra).toMatch(/exercise \(Sun and Mars, 11:28 pm\)/)
    expect(day('q4', '01-04').acts!.skyExtra).toBeUndefined()
    for (const m of months.values())
      for (const d of m.en.days)
        if (d.acts?.skyExtra) expect(['help', 'against']).not.toContain(d.acts.skyState)
  })
  it('never gives a trip to somebody whose travel animal always clashes, when the time is unknown', () => {
    for (const [key, m] of months)
      if (key.startsWith('qy')) for (const d of m.en.days) expect(d.acts?.kind).not.toBe('travel')
  })
  it('keeps to the marks and to the limits of a month', () => {
    for (const [key, m] of months) {
      const used = new Map<string, number>()
      for (const d of m.en.days) {
        const a = d.acts!
        const at = `${key} ${d.iso}`
        expect(a.kind, at).toBeDefined()
        expect(a.side, at).toBe(d.k === 'easy' && a.kind !== 'rest' ? 'leave' : 'do')
        expect(a.lead, at).toBe(d.k === 'easy' ? 'leave' : 'do')
        if (a.kind === 'any') expect(['best', 'good'], at).toContain(d.k)
        if (a.kind === 'rest') expect(['best', 'good'], at).not.toContain(d.k)
        if (a.side === 'leave') expect(['favor', 'travel', 'rest'], at).not.toContain(a.kind)
        used.set(`${a.kind} ${a.side}`, (used.get(`${a.kind} ${a.side}`) ?? 0) + 1)
      }
      for (const [k, n] of used)
        if (k !== 'rest do') expect(n, `${key} ${k}`).toBeLessThanOrEqual(7)
    }
  })
  it('says that there is a reason only where there is one', () => {
    const YES = /makes? a (good|hard) angle|meets (?:your birth|(?:the )?\w+ in your birth chart)/
    for (const [key, m] of months)
      for (const d of m.en.days) {
        const a = d.acts!
        const at = `${key} ${d.iso}: ${a.sajuWhy} | ${a.skyWhy}`
        if (a.basis === 'both') {
          expect(a.skyWhy, at).toMatch(YES)
          expect(a.sajuWhy, at).not.toMatch(/nothing on this/)
        }
        if (a.basis === 'sky') expect(a.sajuWhy, at).toMatch(/nothing on this that day/)
        if (a.basis === 'saju') {
          expect(a.sajuWhy, at).not.toMatch(/nothing on this/)
          expect(a.skyState, at).not.toBe(a.side === 'do' ? 'help' : 'against')
          if (YES.test(a.skyWhy!))
            expect(a.skyWhy, at).toMatch(/don’t count|not (?:for|against)|We went with/)
        }
      }
  })
  // A month without a holiday in either country: on a day off nobody goes to the office.
  it('gives both languages the same kind and the same reasons', () => {
    for (const [key, m] of months)
      for (const d of key.endsWith('2027-04') ? m.en.days : []) {
        const a = d.acts!
        const b = m.ko.days.find((x) => x.iso === d.iso)!.acts!
        const at = `${key} ${d.iso}`
        expect([b.kind, b.side, b.skyState, b.basis], at).toEqual([
          a.kind,
          a.side,
          a.skyState,
          a.basis,
        ])
        expect(!!b.skyExtra, at).toBe(!!a.skyExtra)
        expect(b.words?.length, at).toBe(a.words?.length)
      }
  })
  it('the first line belongs to the kind of the day, and the other one to another kind', () => {
    for (const [key, m] of months)
      for (const L of ['en', 'ko'] as const)
        for (const d of m[L].days) {
          const a = d.acts!
          const at = `${key} ${d.iso} ${L} ${a.kind}`
          const other = a.side === 'do' ? 'leave' : 'do'
          const mine = a[a.side!]
          expect(mine, at).not.toBeNull()
          expect(KIND_OF.get(`${a.side} ${mine!.text}`), `${at}: ${mine!.text}`).toBe(a.kind)
          expect(mine!.kind, at).toBe(a.kind)
          const second = a[other]
          if (second) {
            expect(KIND_OF.get(`${other} ${second.text}`), `${at}: ${second.text}`).toBe(
              second.kind
            )
            // Rest on a day to take it easy may say both what to do and what can wait.
            if (a.kind !== 'rest') expect(second.kind, at).not.toBe(a.kind)
          }
          // On a day to take it easy there is always something small and nice left to do.
          if (d.k === 'easy') expect(a.do && a.leave, at).toBeTruthy()
        }
  })
  it('every day has a name after its kind, and a reason line from each of the two', () => {
    for (const [key, m] of months)
      for (const d of m.en.days) {
        const a = d.acts!
        const at = `${key} ${d.iso}: ${a.title}`
        expect(a.title, at).toMatch(
          a.kind === 'any'
            ? /^(?:A good day|Best day of the month)$/
            : a.side === 'leave'
              ? /: another day$/
              : ({ best: /^Best day /, good: /^Good day /, easy: /^Good day for rest$/ }[
                  d.k as 'best'
                ] ?? /^Okay day /)
        )
        expect(a.under, at).toBe(
          d.k === 'easy' && a.kind === 'rest' ? 'Big plans: another day' : undefined
        )
        expect(a.sajuWhy, at).toMatch(/^Korean astrology \(saju\): .+\.$/)
        expect(a.skyWhy, at).toMatch(/^Western astrology: .+\.$/)
      }
  })
  it('gives the same month twice, and on another day', async () => {
    const again = await build('k1', '2027-02', new Date('2026-06-03T09:00:00Z'))
    const pickOf = (m: PlainMonth) =>
      m.days.map((d) => [d.iso, d.acts?.kind, d.acts?.sajuWhy, d.acts?.skyWhy])
    expect(pickOf(again.en)).toEqual(pickOf(months.get('k1 2027-02')!.en))
  }, 60_000)
})
