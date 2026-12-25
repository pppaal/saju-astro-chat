/**
 * The counselor sheet for 200 made-up births, in both languages and with both systems, saju only and
 * astrology only. Nothing here looks at whether a date is right (tests/accuracy/counselorSheet does);
 * it looks at the text itself: clean letters, plain words, the length, the same input giving the same
 * bytes, and that what is not known or not allowed is not said.
 *
 * @vitest-environment node
 */
import { beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { sheetCases, describeCase } = await import('../../accuracy/lib/sheetPeople')
const { houseTimeWords, loadSheetView } = await import('@/lib/destiny/sheetRows')
const { bodyAt, msToJd } = await import('@/lib/destiny/skyScan')
const { findHouseForLongitude } = await import('@/lib/astrology/foundation/shared')
const { buildCounselorSheet, holidayLine, sheetBirthStamp, writeCounselorSheet } =
  await import('@/lib/destiny/counselorSheet')
const { logger } = await import('@/lib/logger')
type SheetCase = import('../../accuracy/lib/sheetPeople').SheetCase

const COUNT = 200
const MODES = {
  both: { saju: true, astro: true },
  saju: { saju: true, astro: false },
  astro: { saju: false, astro: true },
} as const
type Mode = keyof typeof MODES
const LANGS = ['en', 'ko'] as const
type Lang = (typeof LANGS)[number]
/** Characters. About four English and one and a half Korean characters make a token. */
const MOST: Record<Mode, Record<Lang, number>> = {
  both: { en: 7800, ko: 4700 },
  saju: { en: 6900, ko: 3900 },
  astro: { en: 4100, ko: 2900 },
}

interface Made {
  c: SheetCase
  mode: Mode
  lang: Lang
  birth: string
  today: string
  text: string
}
const made: Made[] = []
const each = (pick: (m: Made) => boolean, check: (m: Made, about: string) => void) => {
  const some = made.filter(pick)
  expect(some.length).toBeGreaterThan(0)
  for (const m of some) check(m, `${m.mode} ${m.lang}: ${describeCase(m.c)}`)
}
const young = (m: Made) => {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: m.c.viewerTimeZone }).format(m.c.now)
  const age = Number(day.slice(0, 4)) - Number(m.c.person.birthDate.slice(0, 4))
  return age - (day.slice(5) < m.c.person.birthDate.slice(5) ? 1 : 0) < 18
}

describeRealEphemeris('counselor sheet: 200 made-up births', () => {
  const errors = vi.spyOn(logger, 'error')
  const warnings = vi.spyOn(logger, 'warn')
  beforeAll(async () => {
    for (const c of sheetCases(COUNT, 4096)) {
      const all = await loadSheetView(c.person, { ...c, sources: MODES.both })
      expect(all.unavailable).toEqual([])
      for (const mode of Object.keys(MODES) as Mode[]) {
        const { saju, astro } = MODES[mode]
        const view = {
          ...all,
          saju: saju ? all.saju : null,
          map: saju ? all.map : null,
          sky: astro ? all.sky : null,
        }
        for (const lang of LANGS) {
          const { birth, today } = writeCounselorSheet(view, lang)
          made.push({ c, mode, lang, birth, today, text: `${birth}\n\n${today}` })
        }
      }
    }
  }, 300_000)

  it('a year that is good because of a planet in a house says for how long it is there', async () => {
    let partly = 0
    for (const c of sheetCases(60, 4096)) {
      if (c.person.birthTimeUnknown || c.person.birthCityUnknown) continue
      const v = await loadSheetView(c.person, { ...c, sources: MODES.both })
      const houseOn = (body: string, day: string, plus = 0) =>
        findHouseForLongitude(
          bodyAt(body, msToJd(Date.parse(`${day}T12:00:00Z`) + plus * 86_400_000))!.lon,
          v.sky!._chart!.houses
        )
      for (const y of v.map!.years.filter((x) => x.through > v.today).slice(0, 12))
        for (const [sign, body, house] of [
          ['saturn7', 'Saturn', 7],
          ['jupiter7', 'Jupiter', 7],
          ['jupiter5', 'Jupiter', 5],
        ] as const) {
          const words = houseTimeWords(v, sign, y, 'en')
          const until = /^until (\w{3} \d+)(?:, (\d{4}))?$/.exec(words)
          if (!until) continue
          partly++
          const day = new Date(`${until[1]}, ${until[2] ?? y.from.slice(0, 4)} UTC`)
            .toISOString()
            .slice(0, 10)
          // A day on either side: noon where this person was born is not noon in Greenwich.
          expect(houseOn(body, y.from, 1), describeCase(c)).toBe(house)
          expect(houseOn(body, day, -1), describeCase(c)).toBe(house)
          expect(houseOn(body, day, 2), describeCase(c)).not.toBe(house)
        }
    }
    expect(partly).toBeGreaterThan(10)
  })

  it('drops no line and reports no trouble', () => {
    expect(made).toHaveLength(COUNT * 6)
    expect(errors).not.toHaveBeenCalled()
    expect(warnings).not.toHaveBeenCalled()
  })

  it('has clean letters and no empty places', () => {
    each(
      () => true,
      ({ text, lang }, about) => {
        expect(text.match(/[\u2e80-\u9fff\uf900-\ufaff]/g), about).toBeNull()
        if (lang === 'en')
          expect(text.match(/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/g), about).toBeNull()
        else expect(text.match(/[A-Za-z]+/g), about).toBeNull()
        expect(text.match(/undefined|\bnull\b|NaN|\[object|Infinity/g), about).toBeNull()
        expect(
          text.match(/\(\)|\( |, ,|;;|: \n|^- .*:$|  |\n\n\n|\.\.|, \.|; \./gm),
          about
        ).toBeNull()
        for (const l of text.split('\n')) expect(l, about).toBe(l.trim())
      }
    )
  })

  it('uses plain words only', () => {
    const FLOWERY = {
      en: /\benerg|\bflow|\bvibe|\baura|\bdestin|\bcosmic|\buniverse|\bjourney|\bten god|\bstem\b|\bbranch\b/i,
      ko: /기운|흐름|에너지|(?<![가-힣])결(?![가-힣])|운명|우주|십성|천간|지지|용신|희신|기신|대운|세운|월운/,
    }
    each(
      () => true,
      ({ text, lang }, about) => expect(text.match(FLOWERY[lang]), about).toBeNull()
    )
  })

  it('stays short', () => {
    each(
      () => true,
      ({ text, mode, lang }, about) =>
        expect(text.length, about).toBeLessThanOrEqual(MOST[mode][lang])
    )
  })

  it('says every row once', () => {
    each(
      () => true,
      ({ text }, about) => {
        const lines = text.split('\n').filter((l) => l.length > 20)
        expect(new Set(lines).size, about).toBe(lines.length)
      }
    )
  })

  it('has no love, partner or money line for somebody under 18', () => {
    each(young, ({ text }, about) =>
      expect(
        text.match(
          /\blov|partner|marri|spouse|\bpay\b|\bboss\b|coworker|사랑|배우자|연애|결혼|직장|상사|동료/gi
        ),
        about
      ).toBeNull()
    )
    each(
      (m) => !young(m) && m.mode !== 'astro',
      ({ text, lang }) => expect(text).toMatch(lang === 'ko' ? /- 사랑, 앞으로/ : /- Love, next/)
    )
  })

  it('does not guess a sex that was not given', () => {
    each(
      (m) => !m.c.person.sex,
      ({ text, lang, mode }, about) => {
        expect(text, about).toMatch(lang === 'ko' ? /^성별 모름/ : /^Sex not given/)
        expect(
          text.match(/husband|wife|boyfriend|girlfriend|남편|아내|남자친구|여자친구/g),
          about
        ).toBeNull()
        if (mode !== 'astro') expect(text).toMatch(lang === 'ko' ? /계산하지 않음/ : /Not counted/)
      }
    )
  })

  it('says what is missing when the birth time or the city is unknown, and only then', () => {
    each(
      () => true,
      ({ c, text, mode, lang }, about) => {
        const { birthTimeUnknown: noTime, birthCityUnknown: noCity } = c.person
        const missing = noTime || (noCity && mode !== 'saju')
        expect(text.includes(lang === 'ko' ? '[모르는 것]' : '[NOT KNOWN]'), about).toBe(missing)
        const houses = lang === 'ko' ? /\d하우스|상승점 (?!,)[가-힣]+자리/ : /house \d|Rising sign/
        if (mode !== 'saju') expect(houses.test(text), about).toBe(!noTime && !noCity)
        expect(text.split('\n')[0].includes(lang === 'ko' ? '시간 모름' : 'time unknown')).toBe(
          noTime
        )
      }
    )
  })

  it('gives the same bytes for the same day, whatever the minute and the order', async () => {
    for (const c of sheetCases(COUNT, 4096).slice(0, 12)) {
      const first = made.find(
        (m) => m.c.person.birthDate === c.person.birthDate && m.mode === 'both'
      )!
      const day = (d: Date) =>
        new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(d)
      const later = [1, 7, 11]
        .map((h) => new Date(c.now.getTime() + h * 3_600_000))
        .filter((d) => day(d) === day(c.now))
      for (const now of [c.now, ...later]) {
        const again = await buildCounselorSheet(c.person, {
          ...c,
          now,
          lang: 'en',
          sources: MODES.both,
        })
        expect(`${again.birth}\n\n${again.today}`, describeCase(c)).toBe(first.text)
      }
    }
  }, 60_000)

  it('keeps the birth part unchanged as long as its stamp is the same', async () => {
    for (const c of sheetCases(COUNT, 4096).slice(20, 30)) {
      const at = async (days: number) => {
        const now = new Date(c.now.getTime() + days * 86_400_000)
        const { birth } = await buildCounselorSheet(c.person, {
          ...c,
          now,
          lang: 'ko',
          sources: MODES.saju,
        })
        return { birth, stamp: sheetBirthStamp(c.person, { ...c, now }) }
      }
      const first = await at(0)
      for (const days of [1, 29]) {
        const next = await at(days)
        if (next.stamp === first.stamp) expect(next.birth, describeCase(c)).toBe(first.birth)
      }
    }
  }, 60_000)

  it('names the holidays of the reader’s country', () => {
    // Valentine's Day and New Year's Eve are in the list: the title promises no day off.
    expect(holidayLine('2026-12-24', 'en')).toMatch(/^Dates people keep in the next three months: /)
    expect(holidayLine('2026-12-24', 'en')).toContain('Christmas')
    expect(holidayLine('2027-01-20', 'ko')).toMatch(/^앞으로 석 달의 명절과 공휴일: /)
    expect(holidayLine('2027-01-20', 'ko')).toContain('설날 2월 7일(일)')
    expect(holidayLine('2027-08-01', 'ko')).toContain('추석 9월 15일(수)')
  })
})

describeRealEphemeris('counselor sheet: births that are easy to get wrong', () => {
  const NOW = new Date('2026-12-26T18:00:00Z')
  const SEOUL = { timeZone: 'Asia/Seoul', latitude: 37.5665, longitude: 126.978 }
  const sheet = async (
    birthDate: string,
    birthTime: string | null,
    sex: 'male' | 'female' | null,
    lang: Lang,
    more: { now?: Date } = {}
  ) => {
    const person = {
      birthDate,
      birthTime: birthTime ?? '12:00',
      birthTimeUnknown: !birthTime,
      birthCityUnknown: false,
      sex,
      ...SEOUL,
    }
    const s = await buildCounselorSheet(person, { now: NOW, ...more, lang, sources: MODES.both })
    return `${s.birth}\n${s.today}`
  }
  const periodsOf = (text: string, lang: Lang) =>
    text
      .split('\n')
      .filter((l) => (lang === 'en' ? /\(about ages / : /\d~\d+세쯤\): /).test(l))
      .map((l) => (lang === 'en' ? /ages (\d+ to \d+)/ : /(\d+~\d+)세쯤/).exec(l)![1])
  const countOf = (text: string, lang: Lang) =>
    text.split('\n').find((l) => l.startsWith(lang === 'en' ? '- Ten-year' : '- 10년씩'))

  it('counts the ages of a ten-year period from its dates, also beside a solar term', async () => {
    // Born hours before the term: the first period starts at once, not at one year old.
    expect(periodsOf(await sheet('1990-02-04', '11:05', 'female', 'ko'), 'ko')).toEqual([
      '30~39',
      '40~49',
    ])
    expect(periodsOf(await sheet('2010-03-06', '01:50', 'female', 'ko'), 'ko')).toEqual([
      '10~19',
      '20~29',
    ])
    expect(periodsOf(await sheet('1957-07-07', '20:00', 'male', 'en'), 'en')).toEqual([
      '60 to 69',
      '70 to 79',
    ])
  })

  it('names in the count only ten-year periods that stand out and are not over', async () => {
    // Nothing reaches the mark: no best and no hardest ten years for this birth.
    expect(countOf(await sheet('1957-07-07', '20:00', 'male', 'ko'), 'ko')).toMatch(
      /뚜렷한 때는 없음$/
    )
    // At eighty one period is left: nothing to compare it with.
    expect(countOf(await sheet('1946-11-08', '09:20', 'female', 'ko'), 'ko')).toBeUndefined()
    let named = 0
    for (const { person } of sheetCases(60, 31)) {
      if (!person.sex) continue
      const s = await buildCounselorSheet(person, { now: NOW, lang: 'en', sources: MODES.saju })
      const line = countOf(s.today, 'en')
      const age = 2026 - Number(person.birthDate.slice(0, 4))
      for (const [, last] of line?.matchAll(/about ages \d+ to (\d+)/g) ?? []) {
        named++
        expect(Number(last), line).toBeGreaterThanOrEqual(age - 1)
      }
    }
    expect(named).toBeGreaterThan(20)
  }, 60_000)

  it('keeps the ten-year rows for the whole saju year, also after one of them ends', async () => {
    const at = async (now: string) => {
      const text = await sheet('1957-07-07', '20:00', 'male', 'en', { now: new Date(now) })
      return text.split('\n').filter((l) => /\(about ages /.test(l))
    }
    // The first period ends on July 9, 2027.
    const before = await at('2027-02-10T03:00:00Z')
    expect(before).toHaveLength(3)
    expect(await at('2027-12-01T03:00:00Z')).toEqual(before)
    expect(await at('2028-03-01T03:00:00Z')).toEqual(before.slice(1))
  })

  it('leads with the Moon sign of the longer part of the day', async () => {
    const at = '1993-02-04'
    expect(await sheet(at, null, 'female', 'ko')).toContain(
      '달 게자리(오전 1시 57분 전에 태어났으면 쌍둥이자리)'
    )
    expect(await sheet(at, null, 'female', 'en')).toContain(
      'Moon Cancer (Gemini if born before 1:57 AM)'
    )
  })

  it('says it cannot know what helps most when the hour could make it any element', async () => {
    for (const lang of LANGS) {
      const text = await sheet('1993-02-04', null, 'female', lang)
      expect(text).toContain(
        lang === 'en'
          ? 'What helps most cannot be told without the birth time: it could be any of the five.'
          : '가장 도움이 되는 것은 태어난 시간 없이는 알 수 없어요. 다섯 가지 모두 될 수 있어요.'
      )
      expect(text).not.toMatch(
        /helps most\)|\(helps\)|\(weighs\)|Helps this person|도움\)|부담\)|부담이 되는 것|이 사람에게 가장/
      )
      expect(text).not.toMatch(/Work and pay|All of life|일과 돈,|삶 전체/)
      expect(countOf(text, lang)).toBeUndefined()
    }
  })
})
