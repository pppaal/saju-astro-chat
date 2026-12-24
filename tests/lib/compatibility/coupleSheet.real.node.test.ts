/**
 * The couple sheet for 200 made-up pairs of every relation, in both languages and with both systems,
 * saju only and astrology only. Whether a date is right is checked in tests/accuracy/coupleSheet; here
 * it is the text itself: clean letters, plain words, the length, the same input giving the same bytes,
 * no word on love or marriage where the two are not a couple, and nothing said that is not known.
 *
 * @vitest-environment node
 */
import { beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { coupleCases, coupleInput, describeCouple, RELATIONS } =
  await import('../../accuracy/lib/couplePeople')
const { coupleBlocks, halvesOf, linesOf } = await import('../../accuracy/lib/parseCoupleSheet')
const { buildCoupleSheet, coupleBirthStamp, coupleExtraRows, loadCoupleView, writeCoupleSheet } =
  await import('@/lib/compatibility/coupleSheet')
const { withCoupleNames } = await import('@/lib/compatibility/couplePickedTimes')
const { mayBeACouple } = await import('@/lib/compatibility/counselor/relationConfig')
const { logger } = await import('@/lib/logger')
type CoupleCase = import('../../accuracy/lib/couplePeople').CoupleCase

const COUNT = 200
const MODES = {
  both: { saju: true, astro: true },
  saju: { saju: true, astro: false },
  astro: { saju: false, astro: true },
} as const
type Mode = keyof typeof MODES
const LANGS = ['en', 'ko'] as const
type Lang = (typeof LANGS)[number]
/** Characters, the names still as {A} and {B}. */
const MOST: Record<Mode, Record<Lang, number>> = {
  both: { en: 12500, ko: 7600 },
  saju: { en: 10000, ko: 6300 },
  astro: { en: 5400, ko: 3600 },
}

interface Made {
  c: CoupleCase
  mode: Mode
  lang: Lang
  birth: string
  today: string
  /** The rows of a question about a far month and year. */
  extra: string[]
  text: string
}
const made: Made[] = []
const each = (pick: (m: Made) => boolean, check: (m: Made, about: string) => void) => {
  const some = made.filter(pick)
  expect(some.length).toBeGreaterThan(0)
  for (const m of some) check(m, `${m.mode} ${m.lang} ${describeCouple(m.c)}`)
}
const all = () => true
const WHO = ['a', 'b'] as const
const young = (c: CoupleCase, who: 'a' | 'b') => {
  const { birthDate, timeZone } = c[who].person
  return [c.viewerTimeZone, timeZone].some((zone) => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(c.now)
    const age = Number(day.slice(0, 4)) - Number(birthDate.slice(0, 4))
    return age - (day.slice(5) < birthDate.slice(5) ? 1 : 0) < 18
  })
}
const isCouple = ({ c }: Made) => mayBeACouple(c.relation) && !WHO.some((who) => young(c, who))

describeRealEphemeris('couple sheet: 200 made-up pairs', () => {
  const errors = vi.spyOn(logger, 'error')
  const warnings = vi.spyOn(logger, 'warn')
  beforeAll(async () => {
    for (const c of coupleCases(COUNT, 8192)) {
      const view = await loadCoupleView(coupleInput(c), { ...c, sources: MODES.both })
      expect(view.unavailable).toEqual([])
      const year = Number(view.today.slice(0, 4)) + 4
      const one = (x: typeof view.a, saju: boolean, astro: boolean) => ({
        ...x,
        saju: saju ? x.saju : null,
        sky: astro ? x.sky : null,
      })
      for (const mode of Object.keys(MODES) as Mode[]) {
        const { saju, astro } = MODES[mode]
        const v = {
          ...view,
          a: one(view.a, saju, astro),
          b: one(view.b, saju, astro),
          saju,
          sky: astro,
          years: saju ? view.years : null,
        }
        for (const lang of LANGS) {
          const { birth, today } = writeCoupleSheet(v, lang)
          const extra = coupleExtraRows(v, { years: [year], months: [{ year, month: 3 }] }, lang)
          const text = [birth, today, ...extra].join('\n\n')
          made.push({ c, mode, lang, birth, today, extra, text })
        }
      }
    }
  }, 600_000)

  it('drops no line, reports no trouble and has every kind of pair', () => {
    expect(made).toHaveLength(COUNT * 6)
    expect(errors).not.toHaveBeenCalled()
    expect(warnings).not.toHaveBeenCalled()
    const pairs = made.filter((m) => m.mode === 'both' && m.lang === 'en').map((m) => m.c)
    for (const r of RELATIONS) expect(pairs.some((c) => c.relation === r)).toBe(true)
    const both = (test: (p: CoupleCase['a']['person']) => boolean) => {
      expect(pairs.some((c) => test(c.a.person) && test(c.b.person))).toBe(true)
      expect(pairs.some((c) => test(c.a.person) !== test(c.b.person))).toBe(true)
    }
    both((p) => p.birthTimeUnknown)
    both((p) => p.birthCityUnknown)
    both((p) => !p.sex)
    both((p) => p.birthDate > '2009')
  })

  it('has clean letters, no empty places and no name but {A} and {B}', () => {
    each(all, ({ text, lang }, about) => {
      const bare = text.replace(/\{[AB]\}/g, '')
      expect(bare.match(/[{}]/g), about).toBeNull()
      expect(bare.match(/[\u2e80-\u9fff\uf900-\ufaff]/g), about).toBeNull()
      if (lang === 'en')
        expect(bare.match(/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/g), about).toBeNull()
      else expect(bare.match(/[A-Za-z]+/g), about).toBeNull()
      expect(text.match(/undefined|\bnull\b|NaN|\[object|Infinity/g), about).toBeNull()
      expect(
        text.match(/\(\)|\( |, ,|;;|: \n|^- .*:$|  |\n\n\n|\.\.|, \.|; \.|\/ \/|: \//gm),
        about
      ).toBeNull()
      for (const l of text.split('\n')) expect(l, about).toBe(l.trim())
    })
    each(all, ({ text, lang }) => {
      const named = withCoupleNames(text, lang === 'ko' ? ['지현', '태호'] : ['Ann', 'Bo'], lang)
      expect(named).not.toMatch(/[{}]/)
      expect(named).toContain(lang === 'ko' ? '지현 님' : 'Ann')
    })
  })

  it('uses plain words, and none that judge the two', () => {
    const FLOWERY = {
      en: /\benerg|\bflow|\bvibe|\baura|\bdestin|\bcosmic|\buniverse|\bjourney|\bten god|\bstem\b|\bbranch\b/i,
      ko: /기운|흐름|에너지|(?<![가-힣])결(?![가-힣])|운명|우주|십성|천간|지지|용신|희신|기신|대운|세운|월운/,
    }
    const JUDGED = {
      en: /compatib|good match|bad match|soulmate|perfect|dislike|between these two|\bfated|score/i,
      ko: /궁합|천생|잘 맞|안 맞|최고의|최악|점수|상극|상생/,
    }
    each(all, ({ text, lang }, about) => {
      expect(text.match(FLOWERY[lang]), about).toBeNull()
      expect(text.match(JUDGED[lang]), about).toBeNull()
    })
  })

  it('says in plain words what an empty letter does to a good time', () => {
    each(all, ({ today, extra }, about) => {
      expect([today, ...extra].join('\n'), about).not.toMatch(/an empty animal|공망인 글자/)
    })
    const some = made.filter((m) => /an animal that counts for less|힘이 덜한 글자/.test(m.today))
    expect(some.length).toBeGreaterThan(10)
  })

  it('stays short', () => {
    each(all, ({ birth, today, mode, lang }, about) =>
      expect(birth.length + today.length + 2, about).toBeLessThanOrEqual(MOST[mode][lang])
    )
  })

  it('says every row once', () => {
    each(all, ({ c, birth, today, text, lang }, about) => {
      const blocks = coupleBlocks(`${birth}\n\n${today}`, lang)
      for (const [name, lines] of Object.entries(blocks)) {
        // Two people may have the same line of their own; twins have all of them.
        const own = ['saju', 'sky', 'slow'].includes(name)
          ? Object.values(halvesOf(lines))
          : [lines]
        for (const some of own) {
          const long = some.filter((l) => l.length > 20)
          expect(new Set(long).size, `${name} ${about}`).toBe(long.length)
        }
      }
      const rows = text.split('\n').filter((l) => / \/ \{B\}: /.test(l))
      expect(new Set(rows).size, describeCouple(c)).toBe(rows.length)
    })
  })

  const LOVE = {
    en: /\blov|partner|marri|spouse|husband|\bwife|wedding|boyfriend|girlfriend|romanc|peach/i,
    ko: /사랑|배우자|연애|결혼|남편|아내|짝의|연인|애인|남자친구|여자친구|도화|식을 올/,
  }
  const WEDDING = { en: /marri|wedding|engage/i, ko: /결혼|식을 올|약혼/ }
  it('has no love, partner or wedding word where the two are not a couple', () => {
    each(
      (m) => !isCouple(m),
      ({ text, lang }, about) => expect(text.match(LOVE[lang]), about).toBeNull()
    )
    each(
      (m) => isCouple(m) && m.mode !== 'astro',
      ({ text, lang }, about) => expect(text, about).toMatch(LOVE[lang])
    )
  })

  it('counts wedding times only for a couple that may marry', () => {
    const mayMarry = ({ c }: Made) => !['spouse', 'ex', 'crush'].includes(c.relation ?? '')
    each(
      (m) => !isCouple(m) || !mayMarry(m),
      ({ text, lang }, about) => expect(text.match(WEDDING[lang]), about).toBeNull()
    )
    each(
      (m) => isCouple(m) && mayMarry(m) && m.mode !== 'astro',
      ({ today, extra, lang }, about) => {
        expect(today, about).toMatch(WEDDING[lang])
        expect(extra.filter((l) => WEDDING[lang].test(l)).length, about).toBeLessThanOrEqual(1)
      }
    )
  })

  it('has no word on pay or work for the one who is under 18', () => {
    each(
      (m) => m.mode !== 'astro' && WHO.some((who) => young(m.c, who)),
      ({ c, birth, lang }, about) => {
        const { A, B } = halvesOf(coupleBlocks(birth, lang).saju)
        for (const [who, lines] of [
          ['a', A],
          ['b', B],
        ] as const)
          if (young(c, who))
            expect(
              lines.join('\n').match(/\bpay\b|\bboss\b|coworker|직장|상사|동료/gi),
              about
            ).toBeNull()
      }
    )
  })

  it('does not guess a sex that was not given', () => {
    const FOR_A_SEX =
      /husband|wife|boyfriend|girlfriend|\bFemale|\bMale|남편|아내|남자친구|여자친구|^여자|^남자/m
    each(all, ({ c, birth, mode, lang }, about) => {
      const b = coupleBlocks(birth, lang)
      const halves = halvesOf(b.saju)
      for (const [who, name] of [
        ['a', 'A'],
        ['b', 'B'],
      ] as const) {
        if (c[who].person.sex) continue
        const head = linesOf(b.head, name)[0]
        expect(head, about).toMatch(lang === 'ko' ? /^성별 모름/ : /^Sex not given/)
        expect([head, ...halves[name]].join('\n').match(FOR_A_SEX), about).toBeNull()
        if (mode === 'astro') continue
        const periods = b.periods.filter((l) => l.startsWith(`- {${name}}`))
        expect(periods, about).toHaveLength(1)
        expect(periods[0]).toMatch(lang === 'ko' ? /계산하지 않음/ : /not counted/)
      }
    })
  })

  it('says for whom the birth time or the city is missing, and only then', () => {
    each(all, ({ c, birth, today, mode, lang }, about) => {
      const b = coupleBlocks(`${birth}\n\n${today}`, lang)
      const [sky, slow] = [halvesOf(b.sky), halvesOf(b.slow)]
      for (const [who, name] of [
        ['a', 'A'],
        ['b', 'B'],
      ] as const) {
        const { birthTimeUnknown: noTime, birthCityUnknown: noCity } = c[who].person
        const missing = noTime || (noCity && mode !== 'saju')
        expect(linesOf(b.unknown, name).length > 0, about).toBe(missing)
        expect(
          linesOf(b.head, name)[0].includes(lang === 'ko' ? '시간 모름' : 'time unknown')
        ).toBe(noTime)
        const placed = /\d하우스|상승점\(|house \d|Rising sign/
        if (mode !== 'saju')
          expect(placed.test(sky[name].join('\n')), about).toBe(!noTime && !noCity)
        if (noTime) expect(slow[name].join('\n')).not.toMatch(/ Moon [a-zA-Z]+ \d|(?<!\d)달 \d+도/)
      }
    })
  })

  it('keeps the names of the block the reader knows, in the same order', () => {
    each(all, ({ birth, today, mode, lang }, about) => {
      const titles = [...`${birth}\n\n${today}`.matchAll(/^\[([^\]]+)\]/gm)].map((m) => m[1])
      expect(new Set(titles).size, about).toBe(titles.length)
      const saju = titles.some((t) => t === 'SAJU' || t === '사주')
      const sky = titles.some((t) => t === 'WESTERN ASTROLOGY' || t === '서양 점성술')
      expect([saju, sky], `${lang} ${about}`).toEqual([MODES[mode].saju, MODES[mode].astro])
    })
  })

  it('gives the same bytes for the same day, whatever the minute', async () => {
    for (const c of coupleCases(COUNT, 8192).slice(0, 8)) {
      const first = made.find(
        (m) => describeCouple(m.c) === describeCouple(c) && m.mode === 'both'
      )!
      const day = (d: Date) =>
        new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(d)
      const later = [1, 9]
        .map((h) => new Date(c.now.getTime() + h * 3_600_000))
        .filter((d) => day(d) === day(c.now))
      for (const now of [c.now, ...later]) {
        const again = await buildCoupleSheet(coupleInput(c), {
          ...c,
          now,
          lang: 'en',
          sources: MODES.both,
        })
        expect([again.birth, again.today], describeCouple(c)).toEqual([first.birth, first.today])
      }
    }
  }, 120_000)

  it('keeps the birth part unchanged as long as its stamp is the same', async () => {
    let same = 0
    for (const c of coupleCases(COUNT, 8192).slice(20, 80)) {
      const at = async (days: number) => {
        const now = new Date(c.now.getTime() + days * 86_400_000)
        const { birth } = await buildCoupleSheet(coupleInput(c), {
          ...c,
          now,
          lang: 'ko',
          sources: MODES.saju,
        })
        return { birth, stamp: coupleBirthStamp(coupleInput(c), { ...c, now }) }
      }
      const first = await at(0)
      for (const days of [1, 15, 29]) {
        const next = await at(days)
        if (next.stamp !== first.stamp) continue
        same++
        expect(next.birth, describeCouple(c)).toBe(first.birth)
      }
    }
    expect(same).toBeGreaterThan(120)
  }, 120_000)

  it('has another stamp for another relation, age, year or time zone', () => {
    const [c] = coupleCases(1, 3)
    const adult = { ...c.a.person, birthDate: '1990-05-05', timeZone: 'America/New_York' }
    const pair = { a: adult, b: adult, relation: 'lover' as string | null }
    const at = (o: object, input = pair) =>
      coupleBirthStamp(input, {
        now: new Date('2026-12-26T14:00:00Z'),
        viewerTimeZone: 'America/New_York',
        ...o,
      })
    const stamps = [
      at({}),
      at({}, { ...pair, relation: 'friend' }),
      at({}, { ...pair, b: { ...adult, birthDate: '2010-05-05' } }),
      at({}, { ...pair, a: { ...adult, birthDate: '2010-05-05' } }),
      at({ now: new Date('2027-02-10T14:00:00Z') }),
      at({ viewerTimeZone: 'Asia/Seoul' }),
    ]
    expect(new Set(stamps).size).toBe(stamps.length)
    expect(at({}, { ...pair, relation: null })).toBe(stamps[0])
  })
})

describeRealEphemeris('couple sheet: pairs that are easy to get wrong', () => {
  const now = new Date('2026-12-26T18:00:00Z')
  const LA = { timeZone: 'America/Los_Angeles', latitude: 34.0522, longitude: -118.2437 }
  const SEOUL = { timeZone: 'Asia/Seoul', latitude: 37.5665, longitude: 126.978 }
  const LONDON = { timeZone: 'Europe/London', latitude: 51.5074, longitude: -0.1278 }
  const born = (
    birthDate: string,
    birthTime: string | null,
    sex: 'male' | 'female',
    place: typeof LA
  ) => ({
    birthDate,
    birthTime: birthTime ?? '12:00',
    birthTimeUnknown: !birthTime,
    birthCityUnknown: false,
    sex,
    ...place,
  })
  const leah = born('1992-02-29', null, 'female', LA)
  const ethan = born('2007-08-07', '22:28', 'male', LONDON)
  const dana = born('1984-12-26', '00:03', 'female', LA)
  const yuna = born('2010-03-06', '01:50', 'female', SEOUL)
  const sheet = (
    a: typeof leah,
    b: typeof leah,
    relation: string,
    viewerTimeZone: string,
    lang: Lang
  ) => buildCoupleSheet({ a, b, relation }, { now, viewerTimeZone, sources: MODES.both, lang })

  it('warns only of a month whose own row says why', async () => {
    // Leah's and Ethan's places meet only a weak friction in February 2027, and Leah's a join.
    const { today } = await sheet(leah, ethan, 'crush', LA.timeZone, 'en')
    expect(today.match(/^- The two together.*$/m)![0]).not.toMatch(/Feb 3|friction/)
    // Both places of this pair meet a weak friction in October 2027, and neither a join.
    const she = born('1996-07-31', '12:15', 'female', SEOUL)
    const he = born('1993-05-24', '06:20', 'male', SEOUL)
    const wedding = (await sheet(she, he, 'engaged', SEOUL.timeZone, 'ko')).today
    expect(wedding).toMatch(/피할 때\(배우자 자리\) [^\n]*2027년 10월 8일~11월 7일/)
    expect(wedding).toMatch(/2027년 10월 8일~11월 7일\(두 사람 모두: 작은 마찰\)/)
    const row = wedding.match(/^- 2027년 10월 8일~11월 7일: .*$/m)![0]
    expect(row.match(/작은 마찰 → 일지 /g)).toHaveLength(2)
    let warned = 0
    for (const c of coupleCases(90, 77)) {
      const v = await loadCoupleView(coupleInput(c), { ...c, sources: MODES.saju })
      if (!v.love) continue
      for (const lang of LANGS) {
        const { today: text } = writeCoupleSheet(v, lang)
        const [rows, picks] = text.split(/\[(?:OUR COUNT|고른 때)\]/)
        for (const [, span] of picks.matchAll(
          /([^;,(]+?) ?\((?:both: small friction|두 사람 모두: 작은 마찰)\)/g
        )) {
          const month = span.replace(/^.*(?:\)|avoid|take care|때) /, '').trim()
          const row = rows.split('\n').find((l) => l.startsWith(`- ${month}: `))
          if (!row) continue
          warned++
          expect(row, describeCouple(c)).toMatch(/riction with day |마찰(?:\(형\))? → [^/]*일지/)
        }
      }
    }
    expect(warned).toBeGreaterThan(5)
  }, 120_000)

  it('says who is under 18, and that a birthday is today', async () => {
    const pair = await sheet(yuna, ethan, 'lover', SEOUL.timeZone, 'en')
    expect(pair.today).toContain('{A} (under 18) Saturday, March 6, 2027, turning 17')
    expect(pair.today).toMatch(/; \{B\} Saturday, August 7, 2027, turning 20\./)
    const korean = await sheet(ethan, yuna, 'lover', SEOUL.timeZone, 'ko')
    expect(korean.today).toContain('{B}(만 18세 미만) 2027년 3월 6일 토요일에 만 17세')
    const birthday = await sheet(dana, ethan, 'friend', LA.timeZone, 'en')
    expect(birthday.today).toContain('Next birthdays: {A} today, turning 42; {B} ')
    const birthdayKo = await sheet(dana, ethan, 'friend', LA.timeZone, 'ko')
    expect(birthdayKo.today).toContain('다음 생일: {A} 오늘 만 42세; {B} ')
  })

  it('the running year month by month has nothing that is over or in the sheet', async () => {
    const at = new Date('2027-02-04T09:00:00Z')
    const v = await loadCoupleView(
      { a: leah, b: ethan, relation: 'crush' },
      { now: at, viewerTimeZone: SEOUL.timeZone, sources: MODES.both }
    )
    for (const lang of LANGS) expect(coupleExtraRows(v, { yearMonths: [2027] }, lang)).toEqual([])
  })

  it('says which of the two is asking', async () => {
    expect((await sheet(leah, ethan, 'crush', LA.timeZone, 'en')).birth).toMatch(
      /^\{A\} \(the one who asks\): Female, born [^\n]*\n\{B\}: Male, born /
    )
    expect((await sheet(leah, ethan, 'crush', LA.timeZone, 'ko')).birth).toMatch(
      /^\{A\}\(묻는 사람\): 여자, [^\n]*\n\{B\}: 남자, /
    )
  })
})
