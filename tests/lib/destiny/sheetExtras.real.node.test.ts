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

const asked = (texts: string[]) =>
  askedTimes(texts, { birthYear: 1996, today: '2026-12-26', timeZone: 'Asia/Seoul' })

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

  it('from eight in the evening, in the time zone of the reader, today is no longer a marked good day', async () => {
    const marked = (iso: string, k: string) => ({
      iso,
      k,
      score: 5,
      lineParts: { rest: 'x.' },
      good: [],
    })
    const loadMonth = async () => ({
      days: [
        marked('2026-12-05', 'best'),
        marked('2026-12-05', 'easy'),
        marked('2026-12-29', 'good'),
      ],
    })
    const line = async (now: string, viewerTimeZone = 'Asia/Seoul') => {
      const opts = { loadMonth, now: new Date(now), viewerTimeZone }
      const said = await ask(['Which day in December 2026 is best?'], opts)
      expect(said).toContain("- Days to go easy in this site's calendar: Sat, Dec 5, 2026")
      return /- Good days in this site's calendar: ([^\n]*)/.exec(said)![1]
    }
    expect(await line('2026-12-05T10:59:00Z')).toBe('Sat, Dec 5, 2026: x; Tue, Dec 29, 2026: x')
    expect(await line('2026-12-05T11:00:00Z')).toBe('Tue, Dec 29, 2026: x')
    expect(await line('2026-12-05T11:00:00Z', 'Europe/London')).toContain('Dec 5')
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

  it('a question about eclipses brings them, one about Saturn does not', async () => {
    const q = 'Do the eclipses touch my chart?'
    expect(await ask([q])).toMatch(/^- Eclipses in the next 12 months: /m)
    expect(await ask([q], { sources: { saju: true, astro: false } })).toBe('')
    // Somebody frightened by "your Saturn return" got a list of eclipse days nobody had asked for.
    const afraid =
      'some lady reading charts on a live told me my saturn return hits in 2027. is she right?'
    for (const asked of ['What does Saturn mean for me?', afraid])
      expect(await ask([asked]), asked).toBe('')
  })

  // The questions of the ninth blind reading that went out with the wrong days, or none.
  it('a stretch and a weekday: those months, and only that weekday', async () => {
    const q =
      '식은 2027년 가을부터 2028년 봄 사이에 하고 싶어요. 상견례는 1월 말이고 토요일이면 좋겠어요.'
    const { months, dates, yearMonths } = asked([`${q} 괜찮은 날로 몇 개만 골라 주실래요?`])
    expect(months).toHaveLength(9)
    expect(yearMonths).toEqual([])
    expect(dates).toHaveLength(39)
    expect(dates.every((d) => new Date(d).getUTCDay() === 6)).toBe(true)
    expect([dates[0], dates[38]]).toEqual(['2027-09-04', '2028-05-27'])
    const text = await ask([`${q} 괜찮은 날로 몇 개만 골라 주실래요?`], { lang: 'ko' })
    expect(text).toMatch(/^- 2028년 3월 5일~4월 3일: /m)
    expect(dayRows(text).filter((l) => !l.includes('(토)'))).toEqual([])
    // The wish holds for the month that is asked about next, and a month alone brings no year.
    const next = asked(['양가에서는 2028년 5월이 어떠냐고 하시는데 그때는 어때요?', q])
    expect(next.dates).toEqual(['2028-05-06', '2028-05-13', '2028-05-20', '2028-05-27'])
    const home = '신혼집은 식 올리기 전에 먼저 들어가 살아도 될까요?'
    expect(asked([home, '2028년 5월은 어때요?', q])).toMatchObject({ yearMonths: [], dates: [] })
    // A long stretch without a weekday is a question about months.
    expect(asked(['Which day between March and August is best?'])).toMatchObject({ dates: [] })
  })

  it('one date brings the days around it, not the month', () => {
    const { dates } = asked(["ok when tho? i'm in a wedding may 15", 'cut my hair or leave it?'])
    expect([dates[0], dates[dates.length - 1], dates.length]).toEqual([
      '2027-05-05',
      '2027-05-19',
      15,
    ])
    expect(asked(['Is May 15 good, or which day in May is better?']).dates).toHaveLength(31)
    expect(asked(['How is March 3, 2028 for it?']).dates[0]).toBe('2028-02-22')
  })

  it('what is due soon brings the days up to the deadline, not the year of the last question', async () => {
    const texts = [
      'ok last thing. if i say yes, what day do i tell them, and do i tell my guys first or after?',
      'my pension kicks in 2033. how does that year look?',
      "company's offering me a buyout and they want an answer by january 29. take it?",
    ]
    const { dates, yearMonths, soon } = asked(texts)
    expect({ yearMonths, soon }).toEqual({ yearMonths: [], soon: false })
    // Nobody is in the office on a weekend.
    expect([dates[0], dates[dates.length - 1], dates.length]).toEqual([
      '2026-12-28',
      '2027-01-29',
      25,
    ])
    expect(await ask(texts)).not.toMatch(/2033/)
    // To name the deadline is not to ask for a day.
    expect(asked([texts[2]]).dates).toEqual([])
    expect(await ask([texts[2]])).toBe('')
    // Without a deadline: the next two weeks. The year stays for a question that goes on about it.
    expect(asked([texts[0], texts[1]])).toMatchObject({ yearMonths: [], dates: [], soon: true })
    expect(asked(['And for my health?', texts[1]])).toMatchObject({ yearMonths: [2033] })
    expect(asked(['세 번째는 제가 먼저 만나자고 해 볼까요? 언제쯤이 좋아요?']).soon).toBe(true)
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

describe('a bare "when?" after "should I?"', () => {
  const at = { birthYear: 1988, today: '2026-12-26', timeZone: 'Asia/Seoul' }
  const soon = (said: string, before: string) => askedTimes([said, before], at).soon

  // The last blind reading: '그럼 언제?' was answered with June and no day before it.
  it.each([
    ['그럼 언제?', '거래처에서 저를 데려가고 싶대요. 옮겨도 될까요?'],
    ['언제쯤이 좋아요?', '헬스장 끊을까요 말까요?'],
    ['언제 옮겨요?', '방을 옮기는 게 나을까요?'],
    ['so when?', 'A client wants to hire me away. Should I go?'],
    ['ok when should i do it', 'do i hand the sale over or keep it one more year?'],
  ])('%s: the next days', (said, before) => expect(soon(said, before)).toBe(true))

  it.each([
    // What only comes with time has its picked months.
    ['언제 만나요?', '저는 왜 아직 혼자일까요?'],
    ['그럼 언제?', '저는 왜 아직 혼자일까요?'],
    ['언제 풀려요?', '가게를 계속해도 될까요?'],
    ['when will it get better?', 'should i keep the shop?'],
    ['언제 결혼해요?', '이 사람이랑 만나도 될까요?'],
    // A time of its own, or a deadline.
    ['4월이면 언제?', '옮겨도 될까요?'],
    ['그래서 해요 말아요?', '소파를 사는 게 나을까요?'],
  ])('%s: not', (said, before) => expect(soon(said, before)).toBe(false))
})

it('two people get the next days only for "when do I do it"', () => {
  const opts = {
    birthYear: 1996,
    today: '2026-12-26',
    timeZone: 'Asia/Seoul',
    fortnight: false,
  }
  const soon = (...texts: string[]) => askedTimes(texts, opts).soon
  expect(soon('when do i tell him?')).toBe(true)
  expect(soon('언제 말해요?', '엄마한테 비밀번호 바꾼다고 말해도 될까요?')).toBe(true)
  expect(soon('그럼 언제?', '집을 합쳐도 될까요?')).toBe(true)
  expect(soon('How does this week look for us?')).toBe(false)
  expect(soon('When will we get married?')).toBe(false)
  expect(soon('Do we fit?')).toBe(false)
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
