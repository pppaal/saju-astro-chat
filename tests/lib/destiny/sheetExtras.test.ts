/**
 * Which years, months and days a question asks for (COUNSELOR_FORM=sheet). The rows themselves are checked in
 * tests/accuracy/rawTables.real.node.test.ts.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest'
import { askedTimes } from '@/lib/destiny/sheetExtras'

const asked = (texts: string[]) =>
  askedTimes(texts, { birthYear: 1996, today: '2026-12-26', timeZone: 'Asia/Seoul' })

describe('the times a question names', () => {
  it('"October or March?" is two months, also in two different years', () => {
    const { months, dates } = asked(['식은 내년 10월이랑 내후년 3월 중에 언제가 나아요?'])
    expect(months).toEqual([
      { year: 2027, month: 10 },
      { year: 2028, month: 3 },
    ])
    expect(dates).toEqual([])
    const days = asked(['식은 내년 10월이랑 내후년 3월 중에 며칠이 나아요?']).dates
    expect([days.length, days[0], days[61]]).toEqual([62, '2027-10-01', '2028-03-31'])
  })

  it('a year or two are asked month by month, many years at once one row each', () => {
    expect(asked(['How is 2030 for me?'])).toMatchObject({ yearMonths: [2030], stretch: [] })
    expect(asked(['2030년 월별로 알려줘요']).yearMonths).toEqual([2030])
    const forties = asked(['What will my forties be like?'])
    expect(forties.yearMonths).toEqual([])
    expect(forties.stretch).toEqual(expect.arrayContaining([2036, 2040, 2045]))
    expect(asked(['Will I be happy?'])).toEqual({
      months: [],
      dates: [],
      yearMonths: [],
      stretch: [],
      soon: false,
      over: false,
      counted: [],
      named: [],
    })
  })

  it('at most two months of days, and none that are over', () => {
    expect(asked(['April, May or June 2028 for the move?']).dates).toEqual([])
    expect(asked(['Which day in March 2025 was the turning point?']).dates).toEqual([])
  })

  it('the next fourteen days stay away when the question is about another time', () => {
    expect(asked(['Can I tell him tomorrow?']).soon).toBe(true)
    expect(asked(['And in the evening?', 'Can I tell him tomorrow?']).soon).toBe(true)
    expect(asked(['Tomorrow, or a day in February 2027?']).soon).toBe(true)
    expect(asked(['Which day in February 2027 is best to sign?']).soon).toBe(false)
    expect(asked(['How is 2033?', 'Can I tell him tomorrow?']).soon).toBe(false)
  })

  // The questions of the ninth blind reading that went out with the wrong days, or none.
  it('a stretch and a weekday: those months, and only that weekday', () => {
    const q =
      '식은 2027년 가을부터 2028년 봄 사이에 하고 싶어요. 상견례는 1월 말이고 토요일이면 좋겠어요.'
    const { months, dates, yearMonths } = asked([`${q} 괜찮은 날로 몇 개만 골라 주실래요?`])
    expect(months).toHaveLength(9)
    expect(yearMonths).toEqual([])
    expect(dates).toHaveLength(39)
    expect(dates.every((d) => new Date(d).getUTCDay() === 6)).toBe(true)
    expect([dates[0], dates[38]]).toEqual(['2027-09-04', '2028-05-27'])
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

  it('what is due soon brings the days up to the deadline, not the year of the last question', () => {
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
    // To name the deadline is not to ask for a day.
    expect(asked([texts[2]]).dates).toEqual([])
    // Without a deadline: the next two weeks. The year stays for a question that goes on about it.
    expect(asked([texts[0], texts[1]])).toMatchObject({ yearMonths: [], dates: [], soon: true })
    expect(asked(['And for my health?', texts[1]])).toMatchObject({ yearMonths: [2033] })
    expect(asked(['세 번째는 제가 먼저 만나자고 해 볼까요? 언제쯤이 좋아요?']).soon).toBe(true)
  })
})

describe('is a day asked for?', () => {
  const at = { birthYear: 1994, today: '2026-12-26', timeZone: 'Asia/Seoul' }
  const has = (...texts: string[]) => {
    const { dates, soon } = askedTimes(texts, at)
    return [...(dates.length ? ['days'] : []), ...(soon ? ['soon'] : [])].join()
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
