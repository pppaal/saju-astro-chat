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
const { BRANCH_ELEMENT_KO, CHEONEUL_GWIIN_MAP } = await import('@/lib/saju/constants')

type PlainMonth = ReturnType<typeof plainMonthFromAssembled>
type Lang = 'en' | 'ko'
type Pillar = 'year' | 'month' | 'day' | 'time'
type Row = readonly [string, string, ('open' | 'grown')?]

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

/** A second reader: takes the English sentence apart and checks it against the facts. */
function prove(sentence: string, side: 'do' | 'leave', c: Case, iso: string): string | null {
  const f = c.facts.get(iso)!
  const p = c.natal.pillars
  const dayAnimal = ANIMAL[f.pillar.branch].en
  const dayElement = ELEMENT_WORD[STEM_ELEMENT[f.pillar.stem]].en
  const own = ELEMENT_WORD[STEM_ELEMENT[p.day[0]]].en
  const parts = (['year', 'month', 'day', 'time'] as Pillar[]).flatMap((k) => {
    const x = p[k]
    return x ? [STEM_ELEMENT[x[0]], BRANCH_ELEMENT_KO[x[1]]] : []
  })
  const named = /^It’s an? (\w+)(?: (\w+))? day\. /.exec(sentence)
  if (named) {
    const words = [named[1], named[2]].filter(Boolean)
    if (!words.every((w) => w === dayAnimal || w === dayElement)) return `wrong day: ${sentence}`
  }
  const s = named ? sentence.slice(named[0].length) : sentence
  let m =
    /^Your (family sign|work sign|school sign|sign for close people|project sign) is the (\w+)( too)?, and (.+)\.$/.exec(
      s
    )
  if (m) {
    const pillar = (
      {
        'family sign': 'year',
        'work sign': 'month',
        'school sign': 'month',
        'sign for close people': 'day',
        'project sign': 'time',
      } as Record<string, Pillar>
    )[m[1]]
    if (c.natal.pillarAlts.some((a) => a.pillar === pillar)) return `unsure pillar: ${s}`
    if (p[pillar]?.[1] !== animalOf(m[2])) return `wrong sign: ${s}`
    const kinds = f.relations.filter((r) => r.natalPillar === pillar).map((r) => r.kind)
    const has = (...k: string[]) => kinds.some((x) => k.includes(x))
    const ok = /classic pair/.test(m[4])
      ? side === 'do' && has('지지육합')
      : /a team/.test(m[4])
        ? side === 'do' && has('반합', '지지삼합')
        : /opposites/.test(m[4])
          ? side === 'leave' && has('지지충')
          : /get along/.test(m[4])
            ? side === 'leave' && has('원진')
            : /two of a kind/.test(m[4])
              ? side === 'leave' && !!m[3] && p[pillar]?.[1] === f.pillar.branch
              : side === 'leave' && has('지지형', '지지해', '지지파')
    if (!ok) return `wrong tie: ${s} (${kinds.join()})`
    const pair = /and (\w+) and (\w+) /.exec(s)
    if (pair && pair[1] !== dayAnimal) return `wrong animal: ${s}`
    return null
  }
  m = /^The (\w+) is one of your two helper animals\.$/.exec(s)
  if (m)
    return side === 'do' &&
      m[1] === dayAnimal &&
      CHEONEUL_GWIIN_MAP[p.day[0]].includes(f.pillar.branch)
      ? null
      : `wrong helper: ${s}`
  const THEME: Record<string, [RegExp, RegExp]> = {
    talk: [/saying what you think/, /too much talk/],
    things: [/getting things done/, /errands that pile up/],
    duty: [/keeping promises/, /duties that pile up/],
    learn: [/learning and being looked after/, /overthinking/],
    friends: [/day for friends/, /rivals/],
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
  m =
    /^(?:For someone born on an? (\w+) day, (.+)|You were born on (?:one|an? (\w+) day) too, and (.+))\.$/.exec(
      s
    )
  if (m) {
    const said = m[1] ?? m[3]
    if (said && said !== own) return `wrong birth element: ${s}`
    if (!m[1] && dayElement !== own) return `not the same element: ${s}`
    return THEME[TOPIC[f.tenGod]][side === 'do' ? 0 : 1].test(s) ? null : `wrong meaning: ${s}`
  }
  const e = STEM_ELEMENT[f.pillar.stem]
  const { primary, secondary, avoid } = c.natal.evidence.yongsin
  const helps = [primary, secondary].filter(Boolean)
  const heavyOnes = [...new Set(avoid)].filter((x) => !helps.includes(x))
  m =
    /^(\d) of the (\d) parts of your birth chart are ([\w, ]+?)(?:, and (\w+) balances them| already)\.$/.exec(
      s
    )
  if (m) {
    const list = m[3].split(/, | or /).map(elementOf)
    const n = parts.filter((x) => list.includes(x)).length
    const ok =
      c.stable &&
      Number(m[1]) === n &&
      Number(m[2]) === parts.length &&
      n * 2 >= parts.length &&
      list.every((x) => heavyOnes.includes(x as never)) &&
      (m[4]
        ? side === 'do' && m[4] === dayElement && helps.includes(e)
        : side === 'leave' && heavyOnes.includes(e))
    return ok ? null : `wrong count: ${s}`
  }
  m =
    /^(?:None|Only (1)) of the (\d) parts of your birth chart is (\w+), so an? (\w+) day helps\.$/.exec(
      s
    )
  if (m)
    return c.stable &&
      side === 'do' &&
      helps.includes(e) &&
      m[3] === dayElement &&
      m[4] === dayElement &&
      parts.filter((x) => x === e).length === Number(m[1] ?? 0)
      ? null
      : `wrong count: ${s}`
  if (/helps your birth chart (most|too)\.$/.test(s))
    return c.stable && side === 'do' && (/most/.test(s) ? primary : secondary) === e
      ? null
      : `wrong help: ${s}`
  if (/works well in your birth chart\.$/.test(s))
    return c.stable && side === 'do' && !helps.includes(e) ? null : `wrong: ${s}`
  if (/^Your birth chart doesn’t need more/.test(s))
    return c.stable && side === 'leave' && heavyOnes.includes(e) ? null : `wrong: ${s}`
  if (/doesn’t sit easily/.test(s)) return c.stable && side === 'leave' ? null : `wrong: ${s}`
  m =
    /^(\w+) (?:cuts|breaks up|dams up|puts out|melts) (\w+), and you were born on an? (\w+) day\.$/.exec(
      s
    )
  if (m)
    return side === 'leave' &&
      m[1] === dayElement &&
      m[2] === own &&
      m[3] === own &&
      TOPIC[f.tenGod] === 'duty'
      ? null
      : `wrong: ${s}`
  m = /^(\w+) takes (effort for|a lot out of) someone born on an? (\w+) day\.$/.exec(s)
  if (m)
    return side === 'leave' &&
      m[1] === dayElement &&
      m[3] === own &&
      TOPIC[f.tenGod] === (m[2] === 'effort for' ? 'things' : 'talk')
      ? null
      : `wrong: ${s}`
  // A named day or a stage: counted by the engine on that side.
  const groups = c.en.days.find((d) => d.iso === iso)!.ev!.groups
  m = /^Korean astrology calls it an? “(.+)” for you\.$/.exec(s)
  if (m)
    return groups.some(
      (g) =>
        g.key.startsWith('marker:') &&
        g.text === m![1] &&
        g.tag.dir === (side === 'do' ? 'lift' : 'pull')
    )
      ? null
      : `not counted: ${s}`
  m = /^In your birth chart that day is (.+)\.$/.exec(s)
  if (m)
    return groups.some(
      (g) =>
        g.key === 'stage' &&
        g.text.includes(`(${m![1]})`) &&
        g.tag.dir === (side === 'do' ? 'lift' : 'pull')
    )
      ? null
      : `not counted: ${s}`
  return `not understood: ${s}`
}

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
      else expect(a.mark, d.iso).toBeNull()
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
        const check = (s: string | undefined, side: 'do' | 'leave') => {
          if (!s) return
          const e = prove(s, side, c, d.iso)
          if (e) wrong.push(`${c.b.birthDate} ${d.iso} ${e}`)
          else proven++
        }
        check(a.do?.why, 'do')
        check(a.do?.short, 'do')
        check(a.leave?.why, 'leave')
        check(a.leave?.short, 'leave')
        const s = sideOf(d.k)
        // The engine's own short reason is the last resort (known birth time only).
        if (s && a.mark && a.mark !== d.ev?.because.short) check(a.mark, s)
        else if (a.mark) expect(c.b.birthTimeUnknown, d.iso).toBe(false)
      }
    expect(wrong).toEqual([])
    expect(proven).toBeGreaterThan(3000)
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
        .filter((r) => r[2] === 'open')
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
        const said = [d.acts?.do?.why, d.acts?.leave?.why, d.acts?.mark].filter(Boolean).join(' ')
        expect(said).not.toMatch(/project sign/)
        if (c.natal.pillarAlts.some((a) => a.pillar === 'day'))
          expect(said).not.toMatch(/sign for close people/)
        if (!c.stable) expect(said).not.toMatch(/helps|balances|already|need more|works well/)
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
