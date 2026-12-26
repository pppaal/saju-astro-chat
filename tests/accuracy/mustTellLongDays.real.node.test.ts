/**
 * The single days inside the weeks a long answer names (src/lib/destiny/mustTell/singleDays.ts), read back
 * from the text of the list. The weeks are chosen from the slow planets and the months, so a day in them can
 * still have letters that clash with, punish or break the day branch of the person who asks. Such days are
 * named with their owner, and a day to pick has nothing against anybody: not in its letters, and not in the
 * live calendar of either person, which is asked here the way the calendar page asks it. Weeks without a day
 * to pick say why: no day in them fits, or not all of their days were looked at.
 * Beside that: a hard month next to the good one in the first year, and every hard month of a time told in
 * one line. The relations of the branches are written here and not taken from the code.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
vi.mock('@/lib/db/prisma', () => {
  const none = () => ({ findUnique: async () => null, upsert: async () => null })
  return { prisma: { natalContextCache: none(), calendarBuildCache: none() }, Prisma: {} }
})

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const { sheetCases, describeCase } = await import('./lib/sheetPeople')
const { coupleCases, coupleInput, describeCouple } = await import('./lib/couplePeople')
const { linesOf } = await import('./lib/tellRef')
const { buildMustTell } = await import('@/lib/destiny/mustTell')
const { buildCoupleMustTell } = await import('@/lib/compatibility/coupleMustTell')
const { collectSajuFacts } = await import('@/lib/destiny/sajuFacts')
const { loadPlainMonth, natalLoader } = await import('@/app/calendar/plainMonthServer')
const { LiveDays } = await import('@/lib/destiny/mustTell/liveDays')
type SheetPerson = import('@/lib/destiny/sheetRows').SheetPerson
type Lang = 'ko' | 'en'

const born = (
  birthDate: string,
  birthTime: string,
  sex: 'female' | 'male',
  [latitude, longitude, timeZone]: [number, number, string]
): SheetPerson => ({
  birthDate,
  birthTime,
  birthTimeUnknown: false,
  birthCityUnknown: false,
  sex,
  timeZone,
  latitude,
  longitude,
})
const NOW = new Date('2026-12-25T10:00:00Z')
const LONG = {
  now: NOW,
  sources: { saju: true, astro: true },
  earlier: [] as string[],
  long: true,
  ziwei: true,
}
const pair = {
  a: born('1992-06-14', '08:40', 'female', [37.4563, 126.7052, 'Asia/Seoul']),
  b: born('1989-11-03', '21:15', 'male', [35.8714, 128.6014, 'Asia/Seoul']),
  relation: 'lover',
}
/** One week in autumn is all that is left for these two, and no day of it fits both. */
const older = {
  a: born('1998-07-03', '06:07', 'male', [52.52, 13.4, 'Europe/Berlin']),
  b: born('1967-05-28', '00:35', 'male', [51.51, -0.13, 'Europe/London']),
  relation: 'lover',
}
const OLDER_ASK = {
  now: new Date('2026-12-31T05:08:00Z'),
  viewerTimeZone: 'America/Chicago',
  lang: 'en' as const,
}
const owner = born('1985-05-09', '13:20', 'female', [37.2636, 127.0286, 'Asia/Seoul'])
const maker = born('1990-03-04', '09:50', 'male', [45.5152, -122.6784, 'America/Los_Angeles'])
const langOf = (question: string): Lang => (/[가-힣]/.test(question) ? 'ko' : 'en')
const list = (note: string) =>
  linesOf(note.slice(Math.max(0, note.search(/\[(?:빠지면|Must not)/))))

// ─── the letters of a day ─────────────────────────────────────────────────────────────

const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'
const DAY = 86_400_000
const daysFrom = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY)
const plusDays = (ymd: string, n: number) =>
  new Date(Date.parse(ymd) + n * DAY).toISOString().slice(0, 10)
/** 22 August 2027 is a 癸酉 day. */
const branchOf = (ymd: string) => BRANCHES[(((daysFrom('2027-08-22', ymd) + 9) % 12) + 12) % 12]
const stemOf = (ymd: string) =>
  '甲乙丙丁戊己庚辛壬癸'[(((daysFrom('2027-08-22', ymd) + 9) % 10) + 10) % 10]
const STEM_CLASHES = '甲庚 乙辛 丙壬 丁癸'.split(' ')
const SIX_CLASHES = '子午 丑未 寅申 卯酉 辰戌 巳亥'.split(' ')
const PUNISHED = '寅巳 巳申 寅申 丑戌 戌未 丑未 子卯 辰辰 午午 酉酉 亥亥'.split(' ')
const BROKEN = '子酉 丑辰 寅亥 卯午 巳申 未戌'.split(' ')
const isAgainst = (a: string, b: string) =>
  [...SIX_CLASHES, ...PUNISHED, ...BROKEN].some((x) => x === a + b || x === b + a)
const dayPillar = (p: SheetPerson) =>
  collectSajuFacts({
    birthDate: p.birthDate,
    birthTime: p.birthTime,
    birthTimeUnknown: p.birthTimeUnknown,
    gender: p.sex ?? 'male',
    timezone: p.timeZone,
    longitude: p.longitude,
  }).pillars.day!
const seatOf = (p: SheetPerson) => dayPillar(p).branch
const stemsClash = (a: string, b: string) => STEM_CLASHES.some((x) => x === a + b || x === b + a)

// ─── the live calendar ────────────────────────────────────────────────────────────────

const months = new Map<string, Promise<Map<string, string>>>()
/** The marks of one month of /calendar for this person, counted where the reader is. */
function liveMarks(p: SheetPerson, ym: string, dayZone: string, now: Date) {
  const key = JSON.stringify([p, ym, dayZone])
  const birth = {
    birthDate: p.birthDate,
    birthTime: p.birthTime,
    gender: p.sex ?? ('male' as const),
    latitude: p.latitude,
    longitude: p.longitude,
    timeZone: p.timeZone,
    birthTimeUnknown: p.birthTimeUnknown,
    ...(p.birthCityUnknown ? { birthCityUnknown: true } : {}),
  }
  const load = async () => {
    const month = await loadPlainMonth({
      birth,
      ym,
      natal: natalLoader(birth, now),
      locale: 'en',
      timeUnknown: p.birthTimeUnknown,
      now,
      cacheTag: null,
      dayZone,
    })
    return new Map(month.days.map((d) => [d.iso, d.k as string]))
  }
  if (!months.has(key)) months.set(key, load())
  return months.get(key)!
}

// ─── reading the list ─────────────────────────────────────────────────────────────────

const OUT = /(?:일진이 맞지 않아 뺄 날|days to leave out \(day letters against them\)): ([^/|]+)/
const PICK = /(?:고를 날|days to pick): ([^/|]+)/
const SPAN = /(\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d)/
/** Why weeks have no day to pick, with the weeks in front of it when others of the same line have one. */
const NO_PICK =
  /(?<=^|\| )((?:\d{4}-\d\d-\d\d~\d{4}-\d\d-\d\d(?:, |: ))*)(?:(하루하루를 다 세지는 않음|the days are not all checked)|(?:두 사람 모두에게 )?맞는 날은 없음|no day fits(?: both of them)?)[^/|]*(?:주 단위로만 말하기|name only the weeks)/g
const MONTHS =
  'January February March April May June July August September October November December'.split(' ')
const WEEKDAYS = {
  ko: '일 월 화 수 목 금 토'.split(' '),
  en: 'Sun Mon Tue Wed Thu Fri Sat'.split(' '),
}
interface Named {
  ymd: string
  who: string[]
  weekday?: string
}
interface Weeks {
  /** What the weeks are for: the time itself, a signature or a move. */
  use: 'time' | 'sign' | 'move'
  spans: Array<[string, string]>
  topic: string
  out: Named[]
  /** Not every such day of the weeks is named. */
  cut: boolean
  pick: Named[]
  /** The weeks that say they have no day to pick, and why. */
  none: Array<{ span: [string, string]; why: 'nothing fits' | 'not all checked' }>
  text: string
}
/** '{A}·{B} 8월 10일, 22일(일); {A} 8월 28일(토)' with the year of the span it lies in. */
function daysIn(text: string, spans: Weeks['spans']): Named[] {
  return text.split('; ').flatMap((group) => {
    const [, names = ''] = /^((?:\{[AB]\}·?)+) /.exec(group) ?? []
    let month = 0
    return group
      .slice(names.length)
      .split(', ')
      .map((x): Named => {
        const m =
          /^ ?(?:(\d+)월 )?(\d+)일(?:\((.)\))?$/.exec(x) ??
          /^ ?(?:([A-Z][a-z]+) )?(\d+)(?: \((...)\))?$/.exec(x)
        if (!m) throw new Error(`not a day: "${x}" in "${text}"`)
        if (m[1]) month = Number(m[1]) || MONTHS.indexOf(m[1]) + 1
        const tail = `-${String(month).padStart(2, '0')}-${m[2].padStart(2, '0')}`
        const ymd = spans
          .flatMap(([a, b]) =>
            [a.slice(0, 4) + tail, b.slice(0, 4) + tail].filter((d) => d >= a && d <= b)
          )
          .shift()
        if (!ymd) throw new Error(`outside its weeks: ${x} in "${text}" ${JSON.stringify(spans)}`)
        return { ymd, who: names.split('·').filter(Boolean), ...(m[3] ? { weekday: m[3] } : {}) }
      })
  })
}
/** Every group of weeks of a list, with its single days. */
const weeksOf = (note: string): Weeks[] =>
  list(note).flatMap(({ topic, text }) => {
    const parts = text.split(' / ')
    return parts.flatMap((part, i): Weeks[] => {
      const usable = /^(?:쓸 수 있는 동안|usable spans): (.+)$/.exec(part)?.[1]
      const own = /(?:서명하기|to sign).*?: \d{4}-/.test(part)
        ? 'sign'
        : /(?:이사하기|move in).*?: \d{4}-/.test(part)
          ? 'move'
          : null
      if (!usable && !own) return []
      const next = parts[i + 1] ?? ''
      const days = own
        ? part
        : [OUT, PICK].some((x) => x.test(next)) || next.match(NO_PICK)
          ? next
          : ''
      const spans = (usable ?? SPAN.exec(part)![0])
        .split(', ')
        .map((x) => SPAN.exec(x)!.slice(1, 3) as [string, string])
      const said = OUT.exec(days)?.[1].trim() ?? ''
      const bare = said.replace(/(?: 등|, among others)$/, '')
      return [
        {
          use: own ?? 'time',
          topic,
          spans,
          out: bare ? daysIn(bare, spans) : [],
          cut: bare !== said,
          pick: PICK.test(days) ? daysIn(PICK.exec(days)![1].trim(), spans) : [],
          none: [...days.matchAll(NO_PICK)].flatMap(([, named, unchecked]) =>
            (named ? spans.filter((x) => named.includes(x.join('~'))) : spans).map((span) => ({
              span,
              why: unchecked ? ('not all checked' as const) : ('nothing fits' as const),
            }))
          ),
          text: `${topic}: ${part} / ${days}`,
        },
      ]
    })
  })
const eachDay = (spans: Weeks['spans']) =>
  spans.flatMap(([a, b]) => Array.from({ length: daysFrom(a, b) + 1 }, (_, i) => plusDays(a, i)))
const isWeekend = (ymd: string) => [0, 6].includes(new Date(ymd).getUTCDay())

interface Asked {
  people: Array<[name: string, person: SheetPerson]>
  note: string
  zone: string
  now: Date
  lang: Lang
  label: string
}
/** Nothing in the letters of the day and nothing in the calendar of anybody is against it. */
async function isFree({ people, zone, now }: Asked, ymd: string): Promise<boolean> {
  const free = await Promise.all(
    people.map(async ([, p]) => {
      const { stem, branch } = dayPillar(p)
      const mark = (await liveMarks(p, ymd.slice(0, 7), zone, now)).get(ymd)
      const letters = isAgainst(branchOf(ymd), branch) || stemsClash(stemOf(ymd), stem)
      return !letters && mark !== 'easy'
    })
  )
  return free.every(Boolean)
}
const SOLO: string[] = [
  '내년 여름에 제 가게를 열어도 될까요? 대출도 받아야 해요.',
  'Should I change jobs next fall?',
  '언제 이사하면 좋을까요?',
  'When should I buy a house?',
]
const COUPLE: string[] = [
  '저희 내년에 결혼해도 될까요? 집은 언제 구하는 게 좋아요?',
  'Should we move in together next fall?',
  '저희 언제 결혼하면 좋을까요?',
  'Should we get married next year? When should we look for a home?',
]
const askOne = async (person: SheetPerson, question: string, zone = person.timeZone, now = NOW) =>
  buildMustTell(person, { ...LONG, now, viewerTimeZone: zone, lang: langOf(question), question })
async function solosOf(count: number, seed: number): Promise<Asked[]> {
  const cases = sheetCases(count, seed).filter((c) => !c.person.birthTimeUnknown)
  return Promise.all(
    cases.map(async (c, i) => {
      const question = SOLO[i % SOLO.length]
      const note = await askOne(c.person, question, c.viewerTimeZone, c.now)
      const label = `${describeCase(c)} | ${question}`
      const at = { note, zone: c.viewerTimeZone, now: c.now, lang: langOf(question), label }
      return { ...at, people: [['', c.person]] as Asked['people'] }
    })
  )
}
async function couplesOf(count: number, seed: number): Promise<Asked[]> {
  const cases = coupleCases(count, seed).filter(
    (c) => !c.a.person.birthTimeUnknown && !c.b.person.birthTimeUnknown
  )
  return Promise.all(
    cases.map(async (c, i) => {
      const question = COUPLE[i % COUPLE.length]
      const lang = langOf(question)
      const note = await buildCoupleMustTell(
        { ...coupleInput(c), relation: 'lover' },
        { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone, lang, question }
      )
      const label = `${describeCouple(c)} | ${question}`
      const at = { note, zone: c.viewerTimeZone, now: c.now, lang, label }
      return {
        ...at,
        people: [
          ['{A}', c.a.person],
          ['{B}', c.b.person],
        ] as Asked['people'],
      }
    })
  )
}

/** Made-up people and couples, asked once for all tests below. */
let everybody: Promise<Asked[]> | null = null
const asked = () =>
  (everybody ??= Promise.all([solosOf(30, 4801), couplesOf(24, 4802)]).then((x) => x.flat()))

describeRealEphemeris('the single days inside the weeks a long answer names', () => {
  it('the wedding of the everyday couple: the day that is hard for both, and hers in the weeks to sign', async () => {
    for (const question of [COUPLE[0], COUPLE[3]]) {
      const lang = langOf(question)
      const note = await buildCoupleMustTell(pair, { ...LONG, lang, question })
      const all = weeksOf(note)
      const [wedding, sign, move] = ['time', 'sign', 'move'].map(
        (x) => all.find((w) => w.use === x)!
      )
      expect(wedding.spans).toEqual([['2027-08-09', '2027-08-30']])
      // 癸酉: a clash with his Rabbit, and the Rooster punishes the Rooster of hers.
      expect(wedding.out).toContainEqual({
        ymd: '2027-08-22',
        who: ['{A}', '{B}'],
        weekday: lang === 'ko' ? '일' : 'Sun',
      })
      // 己卯 is the other weekend day that has to be left out: a clash with her Rooster.
      expect(wedding.out).toContainEqual({
        ymd: '2027-08-28',
        who: ['{A}'],
        weekday: lang === 'ko' ? '토' : 'Sat',
      })
      expect(wedding.pick.length).toBeGreaterThan(0)
      expect(wedding.pick.every((d) => isWeekend(d.ymd))).toBe(true)
      // The slow planets help on 24 May, a 癸卯 day: the line itself names it, so it has to say this too.
      expect(sign.text).toContain('2027-05-24')
      expect(sign.out.map((d) => [d.ymd, d.who])).toContainEqual(['2027-05-24', ['{A}']])
      expect(move.out.length).toBeGreaterThan(1)
    }
  }, 1_800_000)

  it('a leave-out day has letters against exactly the people it names, a day to pick against nobody', async () => {
    const wrong: string[] = []
    const seen = { out: 0, pick: 0, weeks: 0, without: 0 }
    for (const x of await asked()) {
      const seats = x.people.map(([name, p]) => [name, seatOf(p)] as const)
      const against = (ymd: string) =>
        seats.filter(([, seat]) => isAgainst(branchOf(ymd), seat)).map(([name]) => name)
      for (const w of weeksOf(x.note)) {
        const tell = (what: string) => wrong.push(`${what} | ${x.label} | ${w.text}`)
        seen.weeks++
        if (!w.pick.length) seen.without++
        for (const d of w.out) {
          seen.out++
          if (against(d.ymd).join('·') !== d.who.join('·') && d.who.length) tell(`owner ${d.ymd}`)
          if (!against(d.ymd).length) tell(`nothing against ${d.ymd}`)
          if (!!d.weekday !== isWeekend(d.ymd)) tell(`weekend ${d.ymd}`)
        }
        for (const d of w.pick) {
          seen.pick++
          if (against(d.ymd).length) tell(`against ${d.ymd}`)
          if (!d.weekday) tell(`no weekday ${d.ymd}`)
        }
        for (const d of [...w.out, ...w.pick])
          if (d.weekday && d.weekday !== WEEKDAYS[x.lang][new Date(d.ymd).getUTCDay()])
            tell(`weekday ${d.ymd}`)
        // Few days, and nothing is hidden: the list is whole or says that there are more.
        const all = eachDay(w.spans).filter((d) => against(d).length)
        const told = new Set(w.out.map((d) => d.ymd))
        if (!w.cut && all.some((d) => !told.has(d))) tell('hides a day')
        if (w.out.length > 5 * w.spans.length || w.pick.length > 3 * w.spans.length)
          tell('too many')
        // A day on which the slow planets help is the day an answer names.
        for (const [, d] of w.text.matchAll(/(?:도움|for): (.+?)(?: \| |$)/g))
          for (const [ymd] of d.matchAll(/\d{4}-\d\d-\d\d(?!~|\d)(?<!~.{10})/g))
            if (all.includes(ymd) && !told.has(ymd)) tell(`named and silent ${ymd}`)
      }
    }
    expect(wrong).toEqual([])
    expect(seen.weeks).toBeGreaterThan(60)
    expect(seen.out).toBeGreaterThan(200)
    expect(seen.pick).toBeGreaterThan(60)
  }, 1_800_000)

  it('no day to pick is a day the live calendar of the same person calls hard', async () => {
    const wrong: string[] = []
    const seen = { solo: 0, couple: 0 }
    const maker2 = { people: [['', maker]] as Asked['people'], zone: maker.timeZone, now: NOW }
    const known: Asked[] = [
      {
        ...maker2,
        lang: 'en',
        label: 'maker',
        note: await askOne(maker, 'When should I change jobs?'),
      },
    ]
    for (const x of [...known, ...(await asked())])
      for (const w of weeksOf(x.note))
        for (const d of w.pick) {
          seen[x.people.length > 1 ? 'couple' : 'solo']++
          for (const [name, p] of x.people) {
            const mark = (await liveMarks(p, d.ymd.slice(0, 7), x.zone, x.now)).get(d.ymd)
            if (!mark || mark === 'easy') wrong.push(`${d.ymd} ${name} ${mark} | ${x.label}`)
          }
        }
    expect(wrong).toEqual([])
    expect(seen.solo).toBeGreaterThan(30)
    expect(seen.couple).toBeGreaterThan(15)
  }, 1_800_000)

  it('weeks without a day to pick say so, and "no day fits" is true', async () => {
    const wrong: string[] = []
    const seen = { 'nothing fits': 0, 'not all checked': 0, picked: 0 }
    const known: Asked = {
      people: [
        ['{A}', older.a],
        ['{B}', older.b],
      ],
      note: await buildCoupleMustTell(older, { ...LONG, ...OLDER_ASK, question: COUPLE[1] }),
      zone: OLDER_ASK.viewerTimeZone,
      now: OLDER_ASK.now,
      lang: 'en',
      label: 'older',
    }
    for (const x of [known, ...(await asked())])
      for (const w of weeksOf(x.note)) {
        const tell = (what: string) => wrong.push(`${what} | ${x.label} | ${w.text}`)
        for (const span of w.spans) {
          const [a, b] = span
          const picked = w.pick.some((d) => a <= d.ymd && d.ymd <= b)
          const said = w.none.filter((n) => n.span.join() === span.join())
          if (picked) seen.picked++
          for (const { why } of said) seen[why]++
          if (said.length !== Number(!picked)) tell(`${a}~${b} says it ${said.length} times`)
          if (said[0]?.why !== 'nothing fits') continue
          // The days around a hard exact day do not fit either: two weeks for papers, else one.
          const hard = /(?:힘듦|against): ([^|]+)/.exec(w.text)?.[1] ?? ''
          const near = [...hard.matchAll(/(?<!~)\d{4}-\d\d-\d\d(?!~)/g)].map(([d]) => d)
          const apart = w.use === 'sign' ? 14 : 7
          for (const ymd of eachDay([span])) {
            if (
              ymd <= x.now.toISOString().slice(0, 10) ||
              /-(?:12-24|12-25|12-31|01-01)$/.test(ymd)
            )
              continue
            if (near.some((d) => Math.abs(daysFrom(d, ymd)) <= apart)) continue
            if (await isFree(x, ymd)) tell(`${ymd} fits`)
          }
        }
      }
    expect(wrong).toEqual([])
    expect(seen['nothing fits']).toBeGreaterThan(0)
    expect(seen['not all checked']).toBeGreaterThan(5)
    expect(seen.picked).toBeGreaterThan(40)
    const [week] = weeksOf(known.note)
    expect(week.spans).toEqual([['2027-10-01', '2027-10-07']])
    expect(week.text).toMatch(/\| no day fits both of them, say so and name only the weeks/)
  }, 1_800_000)

  it('weeks say that not all days were looked at when the calendar cannot be counted', async () => {
    const broken = vi.spyOn(LiveDays.prototype, 'count').mockRejectedValue(new Error('no calendar'))
    try {
      const all = weeksOf(await askOne(owner, SOLO[0]))
      expect(all.length).toBeGreaterThan(1)
      for (const w of all) {
        expect(w.pick, w.text).toEqual([])
        expect(w.none.map((n) => n.why)).toEqual(w.spans.map(() => 'not all checked'))
      }
    } finally {
      broken.mockRestore()
    }
  }, 1_800_000)

  it('a move is on a weekend and a signature on a working day, and on another day only when none is free', async () => {
    const wrong: string[] = []
    const seen = { wished: 0, other: 0 }
    for (const x of await asked())
      for (const w of weeksOf(x.note).filter(({ use, pick }) => use !== 'time' && pick.length)) {
        const isWished = (ymd: string) => isWeekend(ymd) === (w.use === 'move')
        const wished = w.pick.filter((d) => isWished(d.ymd)).length
        seen[wished ? 'wished' : 'other']++
        if (wished === w.pick.length) continue
        // Never a working day beside a free weekend: the reader would take it for just as good.
        if (wished) wrong.push(`both kinds | ${x.label} | ${w.text}`)
        const near = [...w.text.matchAll(/\d{4}-\d\d-\d\d/g)].map(([d]) => d)
        for (const ymd of eachDay(w.spans).filter(
          (d) => isWished(d) && d.startsWith(w.pick[0].ymd.slice(0, 7))
        )) {
          // The week around a hard exact day is left out as well, and such days are in the text.
          if ((await isFree(x, ymd)) && !near.some((d) => Math.abs(daysFrom(d, ymd)) <= 7))
            wrong.push(`${ymd} is free | ${x.label} | ${w.text}`)
        }
      }
    expect(wrong).toEqual([])
    expect(seen.wished).toBeGreaterThan(20)
    expect(seen.wished).toBeGreaterThan(3 * seen.other)
  }, 1_800_000)

  it('names no single day where no weeks are named, and none from letters when only the sky is asked', async () => {
    const day =
      /뺄 날|고를 날|맞는 날|하루하루|days to (?:leave out|pick)|no day fits|days are not all/
    const unknown = { ...owner, birthTimeUnknown: true }
    expect(await askOne(unknown, SOLO[0])).not.toMatch(day)
    expect(await askOne(owner, '언제 돈이 좀 모일까요?')).not.toMatch(day)
    const [sky, letters] = await Promise.all(
      [
        { saju: false, astro: true },
        { saju: true, astro: false },
      ].map((sources) => buildMustTell(owner, { ...LONG, sources, lang: 'ko', question: SOLO[0] }))
    )
    expect(weeksOf(sky).length).toBeGreaterThan(0)
    expect(sky).not.toMatch(day)
    expect(weeksOf(letters).length).toBeGreaterThan(0)
    for (const w of weeksOf(letters)) expect(w.out.length, w.text).toBeGreaterThan(0)
  }, 1_800_000)

  it('says the same every time, and a follow-up gets the days of its own weeks', async () => {
    const twice = [await askOne(owner, SOLO[0]), await askOne(owner, SOLO[0])]
    expect(twice[0]).toBe(twice[1])
    const next = await buildMustTell(owner, {
      ...LONG,
      lang: 'ko',
      question: '그럼 직원은 언제 뽑아요?',
      earlier: [SOLO[0]],
    })
    for (const w of weeksOf(next)) expect(w.pick.length + w.none.length).toBeGreaterThan(0)
  }, 1_800_000)
})

describeRealEphemeris('the hard side of the first year and of a time told in one line', () => {
  const FIRST = /^(?:시작하고 나서 첫해|The first year after they start)/

  it('names his hard April beside her good one, and the day that is hard for both', async () => {
    for (const question of [COUPLE[0], COUPLE[3]]) {
      const note = await buildCoupleMustTell(pair, { ...LONG, lang: langOf(question), question })
      const year = list(note).find((x) => FIRST.test(x.topic))!
      const quarter = year.text.split(' // ')[2]
      expect(quarter).toMatch(/^(?:2028년 2월~2028년 4월|February 2028~April 2028) \| /)
      const [, plus, minus] = quarter.split(' | ')
      expect(plus).toMatch(/\{A\} 2028-04-04~2028-04-30 /)
      expect(minus).toMatch(/\{B\} 2028-04-04~2028-04-30 [^,]*\((?:월 戌 충|month 戌 clash)\)/)
      expect(minus).toMatch(/\{A\}·\{B\} 2028-04-09 /)
      // Her own hard March stays.
      expect(minus).toMatch(/\{A\} 2028-03-05~2028-04-03 /)
    }
  }, 1_800_000)

  it('no quarter names a good month and hides that it is hard for the other one', async () => {
    const wrong: string[] = []
    let seen = 0
    const { buildCoupleRawTables } = await import('@/lib/compatibility/coupleRawTables')
    const MEETS = /(?:일|월|day|month)(?:·\S+)? \S+ [^,]*(?:충|형|clash|punishment)/
    for (const [i, c] of coupleCases(26, 7301).entries()) {
      const question = COUPLE[i % COUPLE.length]
      const at = { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone, lang: langOf(question) }
      const input = { ...coupleInput(c), relation: 'lover' }
      const note = await buildCoupleMustTell(input, { ...at, question })
      const year = list(note).find((x) => FIRST.test(x.topic))
      if (!year) continue
      const tables = (await buildCoupleRawTables(input, at)).today.split(/\n\n+/)
      const rowsOf = (who: string) =>
        (tables.find((b) => new RegExp(`^\\[\\${who}: (?:월운|MONTHS)`).test(b)) ?? '')
          .split('\n')
          .filter((x) => /^\d{4}-/.test(x))
      for (const quarter of year.text.split(' // ')) {
        const plus = /(?:도움|for): ([^|]+)/.exec(quarter)?.[1] ?? ''
        const minus = /(?:힘듦|against): ([^|]+)/.exec(quarter)?.[1] ?? ''
        const good = /^((?:\{[AB]\}·?)+) (\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d)/.exec(plus)
        if (!good) continue
        for (const who of ['{A}', '{B}']) {
          if (good[1].includes(who)) continue
          for (const row of rowsOf(who)) {
            const [a, b] = [row.slice(0, 10), row.slice(11, 21)]
            const [first, last] = [a > good[2] ? a : good[2], b < good[3] ? b : good[3]]
            // Half a month of it lies in the good one.
            if (daysFrom(first, last) < 14 || !MEETS.test(row.split(' | ').pop()!)) continue
            seen++
            const named = minus
              .split(/, (?=\{)/)
              .some((x) => x.split(' ')[0].includes(who) && x.includes(`${first}~`.slice(0, 7)))
            if (!named) wrong.push(`${describeCouple(c)} | ${who} ${row} | ${quarter}`)
          }
        }
      }
    }
    expect(wrong).toEqual([])
    expect(seen).toBeGreaterThan(8)
  }, 1_800_000)

  it('a time told in one line names every month of it that is hard', async () => {
    const note = await askOne(maker, 'What am I actually good at, and what work fits me?')
    const spring = list(note).find((x) => /March to May 2027/.test(x.text))!
    const hard = /hard inside it: ([^/]+)/.exec(spring.text)![1]
    expect(hard).toMatch(/2027-04-04~2027-05-04 .*\(day 辰 punishment\)/)
    expect(hard).toMatch(/2027-05-05~2027-05-31 .* at work .*\(month 寅 punishment\)/)
  }, 1_800_000)
})
