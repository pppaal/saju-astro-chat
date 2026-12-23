/**
 * 질문 속 해·나이·나이대·달 파서 — 그해 달마다(YEAR DETAIL)를 붙일 해와 그 달의 날마다(MONTH DAYS)를
 * 붙일 달을 고른다(결정론). 시계·돈·세기·세대 같은 숫자는 해가 아니고, '언제 결혼해요?'는 아무것도 내지
 * 않는다.
 */
import { describe, it, expect } from 'vitest'
import {
  mentionedMonths,
  mentionedYears,
  pickDetailMonths,
  pickDetailYears,
} from '@/lib/destiny/lifeYearQuery'

const BIRTH = 1992
const NOW = 2026
const yrs = (t: string) => mentionedYears(t, BIRTH, NOW)

describe('mentionedYears', () => {
  it('calendar years, EN and KO', () => {
    expect(yrs('What happens in 2031?')).toEqual([2031])
    expect(yrs('2031년 운은 어때요?')).toEqual([2031])
    expect(yrs('Why was 2019 so hard for me?')).toEqual([2019])
    expect(yrs('Compare 2019 and 2031')).toEqual([2019, 2031])
  })

  it('ages: at / age / aged / turn / when I am / years old; KO 살·세', () => {
    expect(yrs('What changes at 45?')).toEqual([2037])
    expect(yrs('what about age 50')).toEqual([2042])
    expect(yrs('When I turn 40, will work improve?')).toEqual([2032])
    expect(yrs("when I'm 38")).toEqual([2030])
    expect(yrs('I was 27 years old then')).toEqual([2019])
    expect(yrs('45살에 뭐가 바뀌어요?')).toEqual([2037])
    expect(yrs('만 50세 때는요?')).toEqual([2042])
  })

  it('decades: my 40s / forties / late 30s; KO 40대 / 사십대 / 30대 후반', () => {
    expect(yrs('What will my 40s look like?').slice(0, 3)).toEqual([2032, 2033, 2034])
    expect(yrs('What will my 40s look like?')).toHaveLength(10)
    expect(yrs('my forties')[0]).toBe(2032)
    expect(yrs('40대 운은 어때요?').slice(0, 2)).toEqual([2032, 2033])
    expect(yrs('사십대에는요?')[0]).toBe(2032)
    // 지금 그 나이대(34살)면 올해부터.
    expect(yrs('the rest of my 30s')[0]).toBe(2026)
    expect(yrs('my late 30s')).toEqual([2028, 2029, 2030, 2031])
    expect(yrs('30대 후반')).toEqual([2028, 2029, 2030, 2031])
    expect(yrs('my early 40s')).toEqual([2032, 2033, 2034, 2035])
    // 통째로 지난 나이대는 처음부터.
    expect(yrs('what happened in my 20s')[0]).toBe(2012)
  })

  it('no year: questions without a time, clock times, money, centuries, generations', () => {
    expect(yrs('When will I get married?')).toEqual([])
    expect(yrs('언제 결혼해요?')).toEqual([])
    expect(yrs('Is the meeting at 5 pm a good idea?')).toEqual([])
    expect(yrs('call at 10:30')).toEqual([])
    // 단위 없는 시각 — 맨 'at N' 은 13 이상만 나이(세 살 해의 달 표를 끌어오지 않게).
    expect(yrs('Should I go to the meeting at 3?')).toEqual([])
    expect(yrs('dinner at 7 tonight')).toEqual([])
    expect(yrs('What changes at 13?')).toEqual([2005])
    expect(yrs('What happened when I turned... age 3?')).toEqual([1995])
    expect(yrs('Should I spend $2000 on this?')).toEqual([])
    expect(yrs('I owe 2000 dollars')).toEqual([])
    expect(yrs('2000원 내기')).toEqual([])
    expect(yrs('21세기 이야기')).toEqual([])
    expect(yrs('3세대 가족')).toEqual([])
    // 태어나기 전·100살 넘은 해는 버린다.
    expect(yrs('What about 1985?')).toEqual([])
    expect(yrs('at 120')).toEqual([])
  })

  it('years counted from today; "this year" is left to the month rows', () => {
    expect(yrs('What about next year?')).toEqual([2027])
    expect(yrs('Why was last year so hard?')).toEqual([2025])
    expect(yrs('내년에 이직해도 될까요?')).toEqual([2027])
    expect(yrs('내후년에 결혼하면 어때요?')).toEqual([2028])
    expect(yrs('작년엔 왜 그렇게 힘들었죠?')).toEqual([2025])
    expect(yrs('재작년은요?')).toEqual([2024])
    expect(yrs('지난해와 2031년을 견줘 주세요')).toEqual([2025, 2031])
    expect(yrs('올해는 어때요?')).toEqual([])
    expect(yrs('How is this year?')).toEqual([])
    // 'the next year' 는 앞으로 열두 달이라 달력의 한 해가 아니다.
    expect(yrs('What changes over the next year?')).toEqual([])
    expect(yrs('I changed a lot in the last year')).toEqual([])
    expect(yrs('the next years')).toEqual([])
  })

  it('order of mention, no duplicates', () => {
    expect(yrs('at 45, I mean 2037, then 2040')).toEqual([2037, 2040])
  })
})

describe('pickDetailYears', () => {
  // 2026-12-23 기준: 12개월 창은 2027 을 다 든다.
  const opts = { birthYear: BIRTH, currentYear: NOW, isCovered: (y: number) => y === 2027 }

  it('question first; covered years skipped; at most 2', () => {
    expect(pickDetailYears(['What will my 40s look like?'], opts)).toEqual([2032, 2033])
    expect(pickDetailYears(['2027 and 2031?'], opts)).toEqual([2031])
    expect(pickDetailYears(['2019, 2020, 2021'], opts)).toEqual([2019, 2020])
    expect(pickDetailYears(['2019, 2020, 2021'], { ...opts, max: 1 })).toEqual([2019])
  })

  it('falls back to the previous user turn only when the question names no year', () => {
    expect(pickDetailYears(['And the summer?', 'Why was 2019 so hard?'], opts)).toEqual([2019])
    // 이번 질문이 창 안의 해만 짚으면 앞 턴의 해를 끌어오지 않는다.
    expect(pickDetailYears(['What about 2027?', 'Why was 2019 so hard?'], opts)).toEqual([])
    expect(pickDetailYears(['When will I get married?', 'How is work?'], opts)).toEqual([])
    // '내년'은 달 줄이 이미 덮고, '내후년'·'작년'은 그해 달마다가 온다.
    expect(pickDetailYears(['내년은 어때요?'], opts)).toEqual([])
    expect(pickDetailYears(['내후년은 어때요?', 'Why was 2019 so hard?'], opts)).toEqual([2028])
    expect(pickDetailYears(['Why was last year so hard?'], opts)).toEqual([2025])
    expect(pickDetailYears([], opts)).toEqual([])
  })
})

describe('mentionedMonths', () => {
  const at = (today: string, fallbackYear?: number) => (t: string) =>
    mentionedMonths(t, { birthYear: BIRTH, today, fallbackYear }).map((m) => `${m.year}-${m.month}`)
  const mon = at('2026-12-26')

  it('a month with its year, EN and KO, words and numbers', () => {
    for (const [t, want] of [
      ['What are my best and worst days in March 2027?', '2027-3'],
      ['may 2031?', '2031-5'],
      ['Is Sept. of 2028 good?', '2028-9'],
      ['How is March 15th, 2027 for a wedding?', '2027-3'],
      ['Is June 2027 a good month to move in together?', '2027-6'],
      ['2031년 5월은 어때요?', '2031-5'],
      ['2031년도 5월 10일은요?', '2031-5'],
      ['2027-03-15 어때요', '2027-3'],
      ['2027.3 은요?', '2027-3'],
      ['signing on 3/15/2027', '2027-3'],
    ] as const)
      expect(mon(t), t).toEqual([want])
  })

  it('a month without a year: the year named beside it, the year they were on, else the next one', () => {
    expect(mon('How is April for me?')).toEqual(['2027-4'])
    expect(mon('best days in december')).toEqual(['2026-12'])
    expect(mon('5월은 어때요?')).toEqual(['2027-5'])
    expect(mon('내년 3월에 이직해도 돼요?')).toEqual(['2027-3'])
    expect(mon('내후년 3월은요?')).toEqual(['2028-3'])
    expect(mon('작년 8월엔 왜 그랬어요?')).toEqual(['2025-8'])
    expect(mon('In 2031, is May good?')).toEqual(['2031-5'])
    expect(mon('March or April 2031?')).toEqual(['2031-3', '2031-4'])
    expect(mon('3, 4월 중에 언제가 좋아요?')).toEqual(['2027-3', '2027-4'])
    expect(at('2026-12-26', 2031)('And May?')).toEqual(['2031-5'])
    expect(mon('What happened last March?')).toEqual(['2026-3'])
    expect(at('2027-06-10')('this March was hard')).toEqual(['2027-3'])
    // 12월 하순의 '올해'는 다가오는 해 — '# 오늘' 줄과 같은 규칙. 12월은 이번 12월.
    expect(mon('올해 3월은요?')).toEqual(['2027-3'])
    expect(mon('올해 12월은요?')).toEqual(['2026-12'])
    expect(at('2027-06-10')('올해 3월은요?')).toEqual(['2027-3'])
  })

  it('a date in numbers is read the American way, month first; without a year it is the next one', () => {
    for (const [t, want] of [
      ['Is 3/15 a good day to sign?', '2027-3'],
      ['How about 3/15/2027?', '2027-3'],
      ['Signing on 3/15/27, good idea?', '2027-3'],
      ['3/5 or 3/8 for the interview?', '2027-3'],
      ['My exam is on 04/05', '2027-4'],
      ['Is 12/30 ok?', '2026-12'],
      ['Moving in (2/1). Good?', '2027-2'],
      ['Flight 3/5 at 9am, will it go well?', '2027-3'],
      ['Is 3/4 the right day for this?', '2027-3'],
      ['Can I take 3/15 off?', '2027-3'],
      ['Launch 3/5 of next year?', '2027-3'],
      ['How was 8/3/19 for me?', '2019-8'],
      // 한 달 안의 날들 — 그 달의 날 줄이 답이다.
      ['Between 3/15 and 3/20, which day?', '2027-3'],
      ['A trip 3/15-3/20?', '2027-3'],
      ['March 15 to March 20 for a trip?', '2027-3'],
      ['3/15에 계약해도 돼요?', '2027-3'],
      ['3/5은 어때요?', '2027-3'],
      ['3/15 정도에 이사해요', '2027-3'],
      ['3/15의 운세는요?', '2027-3'],
    ] as const)
      expect(mon(t), t).toEqual([want])
    expect(mon('Is 3/15 or 4/2 better?')).toEqual(['2027-3', '2027-4'])
    expect(at('2027-06-10')('Is 3/15 next year good?')).toEqual(['2028-3'])
    expect(at('2026-12-26', 2031)('And 3/15?')).toEqual(['2031-3'])
  })

  it('numbers with a slash that are no date: fractions, scores, a birthday, no such day', () => {
    for (const t of [
      'I work 24/7',
      'We split it 50/50',
      'He is a 7/10',
      'I would give this week a 4/5',
      'I saved about 1/3 of my salary',
      'For 1/2 the price, should I?',
      'Is it 3/4 done?',
      'It took 1/2 an hour',
      'a 3/16 inch gap',
      'Everything is 1/2 off',
      '2/3의 확률이에요',
      'my birthday is 3/15',
      'my bday is 3/15',
      'DOB 3/15/1992',
      'born 3/15/92',
      '15/3 ok?',
      'Is 2/30 good?',
      'Somewhere from 3/15 to 4/20',
      '2/3 정도 끝났어요',
      'https://example.com/3/15',
    ])
      expect(mon(t), t).toEqual([])
  })

  it('months counted from today', () => {
    expect(mon('How is next month?')).toEqual(['2027-1'])
    expect(mon('이번 달은요?')).toEqual(['2026-12'])
    expect(mon('다음 달 며칠이 좋아요?')).toEqual(['2027-1'])
    expect(mon('다다음 달은요?')).toEqual(['2027-2'])
    expect(mon('지난달은 왜 힘들었죠?')).toEqual(['2026-11'])
  })

  it('no month: verbs, names, counts, wages, birth dates, ranges', () => {
    for (const t of [
      'May I ask about my career?',
      'I may move soon',
      'We march on',
      'Jan and I broke up',
      "I'm in love with June",
      'Will I meet someone in 6 months?',
      '6개월 안에 이직할까요?',
      '월급이 300만원이에요',
      '3월생이에요',
      'I was born in March 1995',
      '생일이 1995년 3월 5일이에요',
      '몇 월이 좋아요?',
      'How is March to June 2027?',
      'Somewhere between March and June 2027',
      '3월부터 6월까지는요?',
      '3~6월은 어때요?',
      'Compare 2027-2031 for me',
      'When will I get married?',
      '내년에 이직해도 될까요?',
    ])
      expect(mon(t), t).toEqual([])
  })
})

describe('pickDetailMonths', () => {
  const opts = { birthYear: BIRTH, today: '2026-12-26' }

  it('the question first; at most two months; a covered month is skipped', () => {
    expect(pickDetailMonths(['2031년 5월은 어때요?'], opts)).toEqual([{ year: 2031, month: 5 }])
    expect(pickDetailMonths(['March, April or May 2027?'], opts)).toEqual([])
    expect(
      pickDetailMonths(['best days this month?'], { ...opts, isCovered: (m) => m.month === 12 })
    ).toEqual([])
  })

  it('a follow-up keeps the year or the month they were on', () => {
    expect(pickDetailMonths(['And May?', 'How is 2031?'], opts)).toEqual([{ year: 2031, month: 5 }])
    expect(pickDetailMonths(['5월은요?', '내후년은 어때요?'], opts)).toEqual([
      { year: 2028, month: 5 },
    ])
    expect(pickDetailMonths(['그럼 며칠이 좋아요?', '2028년 10월 결혼 어때요?'], opts)).toEqual([
      { year: 2028, month: 10 },
    ])
    expect(pickDetailMonths(['Which days are best?', 'How is June 2027?'], opts)).toEqual([
      { year: 2027, month: 6 },
    ])
    // 날을 묻지 않거나 해를 새로 짚으면 앞 턴의 달을 끌어오지 않는다.
    expect(pickDetailMonths(['Will he call me?', 'How is June 2027?'], opts)).toEqual([])
    expect(pickDetailMonths(['Best dates in 2029?', 'How is June 2027?'], opts)).toEqual([])
    expect(pickDetailMonths([], opts)).toEqual([])
  })
})
