/**
 * The rows a question adds to the sheet of one person (COUNSELOR_FORM=sheet), with the real planet
 * tables. First the case the last blind reading had to repair by hand: a wedding in October or in March,
 * in two different years.
 *
 * @vitest-environment node
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildSheetExtras, askedTimes } = await import('@/lib/destiny/sheetExtras')
const { loadSheetView } = await import('@/lib/destiny/sheetRows')
const { writeCounselorSheet } = await import('@/lib/destiny/counselorSheet')
const { logger } = await import('@/lib/logger')
type SheetPerson = import('@/lib/destiny/sheetRows').SheetPerson
type Options = import('@/lib/destiny/sheetExtras').SheetExtrasOptions

// Made-up births.
const SHE: SheetPerson = {
  birthDate: '1996-07-31',
  birthTime: '12:15',
  birthTimeUnknown: false,
  birthCityUnknown: false,
  sex: 'female',
  timeZone: 'Asia/Seoul',
  latitude: 35.23,
  longitude: 128.68,
}
const now = new Date('2026-12-26T03:00:00Z')
const BOTH = { saju: true, astro: true }
const ask = (texts: string[], opts: Partial<Options> = {}, person = SHE) =>
  buildSheetExtras(person, { texts, now, lang: 'en', sources: BOTH, ...opts })
const rows = (text: string) => text.split('\n').filter((l) => l.startsWith('- '))
const dayRows = (text: string) =>
  rows(text).filter((l) =>
    /^- (?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), |\d{4}년 \d+월 \d+일\(.\): )/.test(l)
  )

const HEAD = { en: 'More of the data, for this question:', ko: '이 질문에 필요한 자료 더:' }
const FLOWERY = /\benerg(?:y|ies)\b|\bflows?\b|기운|흐름|에너지|[가-힣]결(?:이|을|은)/i
const CHINESE = /[㐀-鿿]/
const WEDDING = '식은 내년 10월이랑 내후년 3월 중에 언제가 나아요?'

describeRealEphemeris('rows added for one question', () => {
  let sheet = ''
  beforeAll(async () => {
    const { birth, today } = writeCounselorSheet(
      await loadSheetView(SHE, { now, sources: BOTH }),
      'ko'
    )
    sheet = `${birth}\n${today}`
  }, 60_000)
  afterEach(() => vi.restoreAllMocks())

  it('"October or March?" brings both months, also when they are in different years', async () => {
    const text = await ask([WEDDING], { lang: 'ko' })
    expect(text.split('\n')[0]).toBe(HEAD.ko)
    // October 2027 is in the sheet already, March 2028 is not.
    expect(sheet).toContain('- 2027년 10월 8일~11월 7일: ')
    expect(text).not.toMatch(/^- 2027년 10월 8일~/m)
    expect(text).toMatch(/^- 2028년 3월 5일~4월 3일: /m)
    // The count of the later year comes with the answer, not one question later.
    expect(text).toMatch(/^- 일과 돈, 2028년: /m)
    expect(text).toMatch(/^- 사랑, 2028년: /m)
    expect(text).not.toMatch(/2027년: /)
    // Sixty days are longer than the sheet: only when a day is asked for.
    expect(dayRows(text)).toEqual([])
    expect(await ask(['Is October 2027 a good month to move?'])).toBe('')
  })

  it('the days of a month come when a day is asked for, also one question later', async () => {
    const days = dayRows(await ask([WEDDING.replace('언제가', '며칠이')], { lang: 'ko' }))
    expect(days.length).toBe(31 + 31)
    expect(days.some((l) => /10월 9일\(토\)/.test(l))).toBe(true)
    expect(days.some((l) => /3월 11일\(토\)/.test(l))).toBe(true)
    expect(dayRows(await ask(['그럼 며칠이 좋아요?', WEDDING], { lang: 'ko' }))).toHaveLength(62)
    const next = ['What about November 2027?', 'Which day in October 2027 is best?']
    expect(dayRows(await ask(next))).toHaveLength(30)
  })

  it('never repeats a row of the sheet', async () => {
    const said = new Set(rows(sheet))
    for (const q of [WEDDING, '2030년 월별로 알려줘요', '제 40대는 어때요?', '다음 달은 어때요?']) {
      const own = rows(await ask([q], { lang: 'ko' })).filter((l) => said.has(l))
      expect(own, q).toEqual([])
    }
  })

  it('leaves out what the sheet has: this year, next year, no time at all', async () => {
    for (const q of ['Will I be happy?', 'How is 2027?', 'Should I change jobs next year?'])
      expect(await ask([q]), q).toBe('')
  })

  it('a year further away: its months, its picks, its planet dates', async () => {
    const text = await ask(['How is 2030 for me, month by month?'])
    expect(text).toMatch(/^- 2030 \(from Feb/m)
    // January 2030 still belongs to the month that began in December.
    expect(rows(text).filter((l) => /^- \S+ \d+(?:, \d{4})? to /.test(l)).length).toBeGreaterThan(
      11
    )
    expect(text).toMatch(/^- .*2030: /m)
    expect(text).toMatch(/^- Saturn: /m)
    expect(dayRows(text)).toEqual([])
  })

  it('many years at once are one row each, no months', async () => {
    const text = await ask(['What will my forties be like?'])
    for (const y of [2036, 2040, 2045]) expect(text).toContain(`- ${y} (from Feb `)
    expect(text).not.toMatch(/^- \S+ \d+, 2040 to /m)
    expect(dayRows(text)).toEqual([])
  })

  it('at most two months of days, and none that are over', async () => {
    const three = await ask(['April, May or June 2028 for the move?'])
    expect(three).not.toBe('')
    expect(dayRows(three)).toEqual([])
    const past = dayRows(await ask(['Which day in March 2025 was the turning point?']))
    expect(past.filter((l) => l.includes('2025'))).toEqual([])
  })

  it('"tomorrow" gives fourteen days from today of the person who asks', async () => {
    const seoul = dayRows(await ask(['Can I tell him tomorrow?']))
    expect(seoul).toHaveLength(14)
    expect(seoul[0]).toMatch(/^- Sat, Dec 26, 2026: /)
    const chicago = dayRows(
      await ask(['Can I tell him tomorrow?'], { viewerTimeZone: 'America/Chicago' })
    )
    expect(chicago[0]).toMatch(/^- Fri, Dec 25, 2026: /)
  })

  it('the fourteen days stay away when the question is about another time', async () => {
    const first = (qs: string[]) => ask(qs).then((t) => dayRows(t)[0] ?? '')
    expect(await first(['Which day in February 2027 is best to sign?'])).toMatch(/^- Mon, Feb 1, /)
    expect(await first(['How is 2033?', 'Can I tell him tomorrow?'])).toBe('')
    expect(await first(['Tomorrow, or a day in February 2027?'])).toMatch(/ Dec 26, 2026: /)
    expect(await first(['And in the evening?', 'Can I tell him tomorrow?'])).toMatch(/ Dec 26, /)
  })

  it('a planet that stays where the sheet has it is no news', async () => {
    // The sheet ends on Dec 25, 2028: the rest of that year is six days.
    expect(await ask(['How is 2028 for me, month by month?'])).not.toMatch(/: house \d+ on /)
    expect(await ask(['2028년 월별로 알려줘요'], { lang: 'ko' })).not.toMatch(/일에 \d+하우스/)
    expect(await ask(['What will my thirties be like?'])).toMatch(
      /^- Saturn: still in house \d+, house \d+ from /m
    )
  })

  it('childhood brings its ten-year periods, and no eclipses of another question', async () => {
    const text = await ask(['What was my childhood about?', 'What does Saturn mean for me?'])
    expect(text).not.toMatch(/Eclipses/)
    expect(rows(text).length).toBeGreaterThan(0)
    for (const l of rows(text)) {
      expect(l).toMatch(/\(about ages \d+ to \d+\)/)
      expect(Number(/about ages (\d+)/.exec(l)![1])).toBeLessThan(13)
      expect(sheet).not.toContain(l)
    }
  })

  it('marked days of the calendar stand with one reason, and only with both systems', async () => {
    const marked = (iso: string, k: string, score: number, rest: string) => ({
      iso,
      k,
      score,
      lineParts: { rest },
      good: [],
    })
    const loadMonth = vi.fn(async () => ({
      days: [
        marked('2027-10-09', 'best', 9, 'plans go through.'),
        marked('2027-10-14', 'plain', 5, 'nothing much.'),
        marked('2027-10-20', 'easy', 1, 'words come out sharp.'),
      ],
    }))
    const q = ['Which day in October 2027 is best?']
    const text = await ask(q, { loadMonth })
    expect(loadMonth.mock.calls).toEqual([[expect.anything(), '2027-10']])
    expect(text).toContain(
      "- Good days in this site's calendar: Sat, Oct 9, 2027: plans go through\n"
    )
    expect(text).toContain(
      "- Days to go easy in this site's calendar: Wed, Oct 20, 2027: words come out sharp\n"
    )
    expect(text).not.toContain('nothing much')
    await ask(q, { loadMonth, sources: { saju: true, astro: false } })
    expect(loadMonth).toHaveBeenCalledTimes(1)
  })

  it('astrology alone: exact dates, no saju word', async () => {
    const sources = { saju: false, astro: true }
    for (const q of ['Which day in March 2027 is good to sign?', 'How is 2030 for me?']) {
      const text = await ask([q], { sources })
      expect(text.split('\n')[0], q).toBe(HEAD.en)
      expect(text, q).not.toMatch(/\b(?:yang|yin|wood|Rat|Ox|Goat|saju|helps|weighs)\b/)
    }
    // Without the birth time there is no house.
    const noTime = await ask(
      ['How is 2030 for me?'],
      { sources },
      { ...SHE, birthTime: '12:00', birthTimeUnknown: true }
    )
    expect(noTime).not.toMatch(/house/)
  })

  it('a question about the planets brings the eclipses', async () => {
    expect(await ask(['What does Saturn mean for me?'])).toMatch(
      /^- Eclipses in the next 12 months: /m
    )
    expect(
      await ask(['What does Saturn mean for me?'], { sources: { saju: true, astro: false } })
    ).toBe('')
  })

  it('under 18: no partner, no love month, no money pick', async () => {
    const child = { ...SHE, birthDate: '2011-07-31' }
    for (const lang of ['en', 'ko'] as const) {
      const q = lang === 'en' ? 'How is 2030, month by month?' : '2030년 월별로 알려줘요'
      const text = await ask([q], { lang }, child)
      expect(text).not.toBe('')
      expect(text).not.toMatch(/husband|wife|partner|love|marri|남편|아내|배우자|연애|결혼|애인/i)
    }
  })

  it('plain words, clean letters, the same bytes twice', async () => {
    for (const lang of ['en', 'ko'] as const)
      for (const q of lang === 'en'
        ? ['How is 2030, month by month?', 'Can I tell him tomorrow?', 'And my forties?']
        : [WEDDING, '내일 말해도 될까요?', '제 40대는 어때요?']) {
        const text = await ask([q], { lang })
        expect(text, q).not.toBe('')
        expect(text, q).not.toMatch(FLOWERY)
        expect(text, q).not.toMatch(CHINESE)
        expect(text, q).not.toMatch(/undefined|NaN|null|\[object/)
        if (lang === 'en') expect(text, q).not.toMatch(/[가-힣]/)
        expect(await ask([q], { lang })).toBe(text)
      }
  })

  it('stays short: two months of days in two languages, a year month by month', async () => {
    const days = 'Which days in October 2027 or March 2028 are good for the wedding?'
    expect((await ask([days])).length).toBeLessThan(9_900)
    expect((await ask([WEDDING.replace('언제가', '며칠이')], { lang: 'ko' })).length).toBeLessThan(
      5_900
    )
    expect((await ask([WEDDING], { lang: 'ko' })).length).toBeLessThan(1_200)
    expect((await ask(['October 2027 or March 2028 for the wedding?'])).length).toBeLessThan(2_000)
    expect((await ask(['How is 2030, month by month?'])).length).toBeLessThan(3_400)
  })

  it('one part that fails leaves the others', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const text = await ask(['Which day in October 2027 is best?'], {
      loadMonth: async () => {
        throw new Error('store away')
      },
    })
    expect(dayRows(text).filter((l) => / Oct \d+, 2027: /.test(l))).toHaveLength(31)
    expect(warn.mock.calls.some(([m]) => String(m).includes('marked days failed'))).toBe(true)
  })
})

describe('is a day asked for?', () => {
  const at = { birthYear: 1994, today: '2026-12-26', timeZone: 'Asia/Seoul' }
  const has = (...texts: string[]) => {
    const { days, soon } = askedTimes(texts, at)
    return [...(days.length ? ['days'] : []), ...(soon ? ['soon'] : [])].join()
  }

  it('not when a day is only part of the story, or a month is the answer', () => {
    for (const q of [
      '거래처에서 급하다고 하면 주말에도 해 주고 추가비 얘기는 못 꺼내요. 올려 달라고 해도 될까요?',
      '애들 다 내보내고 나니 하루가 너무 길어요. 저는 뭘 하면서 살아야 할까요?',
      '계약이 3월 말에 끝나요. 언제 말 꺼내는 게 좋아요?',
      'i was gonna surprise him with a weekend away in april, just us. good idea or too much?',
      'I work every weekend. Should I quit?',
      'The surgery is on March 14. Should I worry?',
    ])
      expect(has(q), q).toBe('')
    // Nor one question later.
    expect(has('And my health?', 'The days are so long now. What should I do?')).toBe('')
  })

  it('yes when a day, a date or a week is', () => {
    for (const q of [
      'My interview is on Friday. How do I prepare?',
      'What about tomorrow?',
      'when should i tell her',
      '내일 말해도 될까요?',
      '이번 주에 연락할까요?',
      'And after that?',
    ])
      expect(has(q, 'Is this week good?'), q).toBe('soon')
    for (const q of [
      'How is March 14 for the surgery?',
      'Which weekend in April is best?',
      '3월 9일에 이사해요. 괜찮을까요?',
      '4월 몇째 주가 좋아요?',
    ])
      expect(has(q), q).toBe('days')
  })
})

it('two people have no fourteen days, so a named month keeps its days', () => {
  const opts = { birthYear: 1996, today: '2026-12-26', timeZone: 'Asia/Seoul' }
  const texts = ['Which day in December 2026?']
  expect(askedTimes(texts, opts)).toMatchObject({ days: [], soon: true })
  expect(askedTimes(texts, { ...opts, fortnight: false })).toMatchObject({
    days: [{ year: 2026, month: 12 }],
    soon: false,
  })
})
