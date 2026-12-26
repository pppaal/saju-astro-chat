/**
 * 질문 속 해·나이·나이대·달 파서 — 그해 달마다(YEAR DETAIL)를 붙일 해와 그 달의 날마다(MONTH DAYS)를
 * 붙일 달을 고른다(결정론). 시계·돈·세기·세대 같은 숫자는 해가 아니고, '언제 결혼해요?'는 아무것도 내지
 * 않는다.
 */
import { describe, it, expect } from 'vitest'
import {
  ASKS_WHEN,
  askedYearView,
  mentionedMonths,
  mentionedYears,
  pickDetailMonths,
  pickStretchYears,
  pickDetailYears,
  timeTexts,
  yearsAskedFor,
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
    expect(yrs('What about my 40th birthday?')).toEqual([2032])
    expect(yrs('What changes at the age of 40?')).toEqual([2032])
    expect(yrs('Will I find love by 40?')).toEqual([2032])
    expect(yrs('what about when I hit 50')).toEqual([2042])
    expect(yrs("What if I wait until I'm 40?")).toEqual([2032])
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
    // 2세는 아이다 — 두 살 때는 '때', '에'가 붙거나 '살'이라 쓴다.
    expect(yrs('우리 2세는 언제 볼까?')).toEqual([])
    expect(yrs('2세 계획은 언제가 좋을까요?')).toEqual([])
    expect(yrs('2세 때 무슨 일이 있었나요?')).toEqual([1994])
    expect(yrs('두 살 때는요? 아니, 2살 때요')).toEqual([1994])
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

/** 사람들이 실제로 때를 말하는 방식 — 낱말로 쓴 나이, 햇수, 지난 일, 날이 먼저인 날짜. */
describe('times named in plain words', () => {
  const mon = (t: string, today = '2026-12-26') =>
    mentionedMonths(t, { birthYear: BIRTH, today }).map((m) => `${m.year}-${m.month}`)

  it('ages in words, EN and KO; counts of things are no age', () => {
    expect(yrs('What changes when I turn forty?')).toEqual([2032])
    expect(yrs('Will I be settled at thirty-eight?')).toEqual([2030])
    expect(yrs('마흔에는 뭐가 바뀌어요?')).toEqual([2032])
    expect(yrs('서른다섯 살은요?')).toEqual([2027])
    expect(yrs('쉰 넘어서는 어때요?')).toEqual([2042])
    for (const t of [
      'Is a meeting at one ok?',
      'We are thirty people',
      '서른 명이 모여요',
      '쉰 목소리가 나와요',
    ])
      expect(yrs(t), t).toEqual([])
  })

  it('so many years from now, or ago', () => {
    for (const [t, want] of [
      ['Where will I be in 3 years?', 2029],
      ['What does ten years from now look like?', 2036],
      ['And the year after next?', 2028],
      ['Why did we split up two years ago?', 2024],
      ['3년 뒤에는 어때요?', 2029],
      ['십 년 후 제 모습은요?', 2036],
      ['5년 전엔 왜 그렇게 힘들었어요?', 2021],
    ] as const)
      expect(yrs(t), t).toEqual([want])
    for (const t of [
      'Over the last 3 years I changed a lot',
      'In three years of marriage we never fought',
      '2년 전세 계약해도 돼요?',
      '3년 후배랑 만나요',
      '이십오 년 뒤',
      '2~3년 뒤엔 자리 잡을까요?',
    ])
      expect(yrs(t), t).toEqual([])
    expect(mon('2년 뒤 5월은요?')).toEqual(['2028-5'])
  })

  it('a birth year is not the year they ask about', () => {
    expect(yrs('I was born in 1995. How is my career?')).toEqual([])
    expect(yrs('1995년생이에요')).toEqual([])
    expect(yrs('1995년 3월 5일에 태어났어요')).toEqual([])
    expect(mon('I was born in 1995. How is March?')).toEqual(['2027-3'])
    expect(yrs('Will my baby be born in 2028?')).toEqual([2028])
    expect(yrs('2031년 생일은 어때요?')).toEqual([2031])
  })

  it('a question about the past looks back: a bare month, and "this year" in late December', () => {
    for (const [t, want] of [
      ['Why was March so hard?', '2026-3'],
      ['How was March this year?', '2026-3'],
      ['What happened in August?', '2026-8'],
      ['올해 3월 어땠어요?', '2026-3'],
      ['3월은 왜 그렇게 힘들었어요?', '2026-3'],
      ['지난 8월은요?', '2026-8'],
      ['3월이 힘들었던 이유가 뭐예요?', '2026-3'],
      ['What went wrong in May?', '2026-5'],
      // 앞날을 묻거나 상담사에게 묻는 말은 그대로 앞으로 오는 달.
      ['올해 3월은 어때요?', '2027-3'],
      ['3월에 이사하기로 했는데 괜찮아요?', '2027-3'],
      ['What did you say about March 5?', '2027-3'],
    ] as const)
      expect(mon(t), t).toEqual([want])
    expect(mon('How was March?', '2027-02-10')).toEqual(['2026-3'])
    expect(yrs('올해는 왜 그렇게 힘들었어요?')).toEqual([2026])
    expect(yrs('How was this year for me?')).toEqual([2026])
  })

  it('two questions at once: each month follows its own sentence', () => {
    expect(mon('Why was this year so hard? Will March be better?')).toEqual(['2027-3'])
    expect(mon('올해는 왜 그렇게 힘들었어요? 3월엔 나아질까요?')).toEqual(['2027-3'])
    expect(mon('Why was last year so hard? Will March be better?')).toEqual(['2027-3'])
    expect(mon('How was 2019? And March?')).toEqual(['2019-3'])
    expect(mon('In 2026, how is March?')).toEqual(['2026-3'])
    expect(yrs('How was your day? Is this year good for a move?')).toEqual([])
    expect(yrs('올해 왜 그렇게 힘들었어요? 내년은 나아질까요?')).toEqual([2026, 2027])
  })

  it('a bare month in lower case, a month before "next year", and dates with the day first', () => {
    for (const [t, want] of [
      ['how about march?', '2027-3'],
      ['june?', '2027-6'],
      ['ok, and may?', '2027-5'],
      ['March next year, will I change jobs?', '2027-3'],
      ['Is 15/3/2027 a good day?', '2027-3'],
      ['Wedding on 05.03.2027?', '2027-3'],
    ] as const)
      expect(mon(t), t).toEqual([want])
    for (const t of ['We march on', 'I hope you may', 'version 1.2.2027 is out'])
      expect(
        mon(t).filter((m) => m !== '2027-2'),
        t
      ).toEqual([])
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

  it('a whole decade is answered by the year rows, not by two years of months', () => {
    const rows = (y: number) => y >= 2016 && y <= 2041
    const pick = (...texts: string[]) => pickDetailYears(texts, { ...opts, hasYearRow: rows })
    for (const q of ['What will my 40s look like?', '제 40대는 어떨까요?', 'How were my 20s?'])
      expect(pick(q), q).toEqual([])
    // 한두 해를 짚으면 그해 달마다가 그대로 온다.
    expect(pick('Is 2033 a good year to marry?')).toEqual([2033])
    expect(pick('What happens at 45?')).toEqual([2037])
    // 줄이 하나도 없는 먼 십 년은 부르는 쪽이 줄을 낼 수 없으면 첫 두 해의 달이다.
    expect(pick('What will my 60s look like?')).toEqual([2052, 2053])
  })

  it('pickStretchYears: only a stretch of years, from this question or the open topic', () => {
    const at = { birthYear: BIRTH, currentYear: NOW }
    expect(pickStretchYears(['What will my 60s look like?'], at)).toEqual(
      Array.from({ length: 10 }, (_, i) => 2052 + i)
    )
    expect(pickStretchYears(['And the money part?', '60대는 어떨까요?'], at)).toHaveLength(10)
    for (const q of ['Is 2033 a good year?', '2019 or 2020?', 'Should I quit?', '내년은요?'])
      expect(pickStretchYears([q], at), q).toEqual([])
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

  it('a date right after the thing it belongs to, and with room around the slash', () => {
    for (const [t, want] of [
      ['Baby is due 6/7', '2027-6'],
      ['Surgery 2/9, should I worry?', '2027-2'],
      ['Wedding 10/10', '2027-10'],
      ['Party 7/4', '2027-7'],
      ['Wedding 5/1 or party 5/8, which is luckier?', '2027-5'],
      ['Interview 1/5 then a flight 1/9', '2027-1'],
      ['The movers come 1/2', '2027-1'],
      ['Mom is coming 1/8', '2027-1'],
      ['3 / 15', '2027-3'],
      ['Is 3 / 5 good?', '2027-3'],
      ['3 / 15 / 2027 ok?', '2027-3'],
    ] as const)
      expect(mon(t), t).toEqual([want])
  })

  it('9/11 is a date only where somebody looks ahead', () => {
    for (const t of [
      'Is 9/11 a good day to sign?',
      'How about 9/11?',
      'Will 9/11 work for the move?',
      'Should we fly on 9/11',
      '9/11은 어때요?',
      'Party 9/11, is that ok?',
    ])
      expect(mon(t), t).toEqual(['2027-9'])
    expect(mon('Signing on 9/11/2027')).toEqual(['2027-9'])
    for (const t of [
      'Since 9/11 my family changed',
      'My dad was a firefighter on 9/11',
      '9/11 happened when I was a kid',
      '9/11 made me afraid of flying',
      'I lost my uncle on 9/11. Will I find peace?',
      'What happened on 9/11?',
      'I still think about 9/11 every day',
      'the 9/11 attacks',
      '9/11 테러 이후로 힘들어요',
    ])
      expect(mon(t), t).toEqual([])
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
      '8/10 would recommend',
      '3/4 time feels right for this song',
      'The rooms are 3 / 4 full',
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

/**
 * 이어 묻는 대화 — 질문마다 그달의 날(MONTH DAYS)과 그해의 달(YEAR DETAIL)을 붙일 때를 앞 대화가 짚은
 * 때로 읽는다. 세 번째 질문부터 2031년 7월 대신 2027년 7월의 날이 붙던 일을 막는다.
 */
describe('a chat that goes on: each question keeps the time the chat is about', () => {
  type Turn = { q: string; a?: string; month?: string; year?: number | number[] }
  /** 오늘 2026-12-26 — 12개월 창은 2027년을 다 든다. */
  const read = (turns: Turn[]) =>
    turns.map(({ q }, i) => {
      const earlier = turns.slice(0, i).flatMap((t) => [
        { role: 'user', content: t.q },
        { role: 'assistant', content: t.a ?? 'It depends on the two of you.' },
      ])
      const texts = timeTexts(q, earlier)
      return {
        q,
        month: pickDetailMonths(texts, { birthYear: BIRTH, today: '2026-12-26' })
          .map((m) => `${m.year}-${m.month}`)
          .join(' '),
        year: pickDetailYears(texts, {
          birthYear: BIRTH,
          currentYear: NOW,
          isCovered: (y) => y === 2027,
        }).join(' '),
      }
    })
  const expected = (turns: Turn[]) =>
    turns.map(({ q, month = '', year = [] }) => ({ q, month, year: [year].flat().join(' ') }))

  it.each<[string, Turn[]]>([
    [
      'month after month, EN',
      [
        { q: 'How does May 2031 look for me?', month: '2031-5', year: 2031 },
        { q: 'And June?', month: '2031-6', year: 2031 },
        { q: 'And July?', month: '2031-7', year: 2031 },
        { q: 'And August?', month: '2031-8', year: 2031 },
        { q: 'Which days are best?', month: '2031-8', year: 2031 },
      ],
    ],
    [
      'month after month, KO',
      [
        { q: '2031년 5월은 어때요?', month: '2031-5', year: 2031 },
        { q: '6월은요?', month: '2031-6', year: 2031 },
        { q: '7월은요?', month: '2031-7', year: 2031 },
        { q: '그럼 며칠이 좋아요?', month: '2031-7', year: 2031 },
        { q: '23일은요?', month: '2031-7', year: 2031 },
      ],
    ],
    [
      'years from now, then a month',
      [
        { q: 'Where will I be in 3 years?', year: 2029 },
        { q: 'And in May?', month: '2029-5', year: 2029 },
        { q: 'Why is May so strong?', month: '2029-5', year: 2029 },
        { q: 'And June?', month: '2029-6', year: 2029 },
      ],
    ],
    [
      'looking back at the year that is ending, KO',
      [
        { q: '올해 3월은 왜 그렇게 힘들었어요?', month: '2026-3', year: 2026 },
        { q: '4월은요?', month: '2026-4', year: 2026 },
      ],
    ],
    [
      'the coming year, then a look back at August',
      [
        { q: 'How is 2027 for me?' },
        // 2027년은 달 줄이 이미 다 든다 — 지나온 8월의 날만 붙는다.
        { q: 'Why was August so hard?', month: '2026-8' },
      ],
    ],
    [
      'a year, then a word, then a month',
      [
        { q: 'How is 2031?', year: 2031 },
        { q: 'Why?', year: 2031 },
        { q: 'And in March?', month: '2031-3', year: 2031 },
      ],
    ],
    [
      'the newest year wins',
      [
        { q: 'Tell me about 2031.', year: 2031 },
        { q: 'And 2035?', year: 2035 },
        { q: 'How is June?', month: '2035-6', year: 2035 },
        { q: 'And the year after?', year: 2036 },
        { q: 'And in June?', month: '2036-6', year: 2036 },
      ],
    ],
    [
      'the year and month after the one they were on, KO',
      [
        { q: '2031년 5월은 어때요?', month: '2031-5', year: 2031 },
        { q: '그다음 달은요?', month: '2031-6', year: 2031 },
        { q: '그 다음 해는요?', year: 2032 },
        { q: '5월은요?', month: '2032-5', year: 2032 },
      ],
    ],
    [
      'over New Year: January after a December is the next year',
      [
        { q: 'How is November 2031?', month: '2031-11', year: 2031 },
        { q: 'And December?', month: '2031-12', year: 2031 },
        { q: 'And January?', month: '2032-1', year: 2031 },
        { q: 'And February?', month: '2032-2', year: 2031 },
        { q: 'And the month after that?', month: '2032-3', year: 2031 },
      ],
    ],
    [
      'no year named: the next such month, as before',
      [
        { q: 'How is my love life?' },
        { q: 'And in December?', month: '2026-12' },
        { q: 'And March?', month: '2027-3' },
        { q: '다음 달은요?', month: '2027-1' },
        { q: '3월은요?', month: '2027-3' },
      ],
    ],
    [
      'this year after a far year: the far year is over',
      [{ q: '2031년 어때요?', year: 2031 }, { q: '올해는요?' }, { q: '3월은요?', month: '2027-3' }],
    ],
    [
      'back to days of a month after another topic',
      [
        { q: 'Is June 2029 a good month to marry?', month: '2029-6', year: 2029 },
        { q: 'Will his mother like me?', year: 2029 },
        { q: 'What about the 12th?', month: '2029-6', year: 2029 },
      ],
    ],
  ])('%s', (_, turns) => {
    expect(read(turns)).toEqual(expected(turns))
  })

  // 'When will I …?' 처럼 때를 묻는 질문은 답이 말한 때로 이어진다.
  it.each<[string, Turn[]]>([
    [
      'a when-question goes on with the year the answer named first',
      [
        {
          q: 'When should we get married?',
          a: '**2029 is the strongest year for the two of you, with 2032 next.**\n\nIt has been heavy since 2024.',
        },
        { q: 'Which month would be best?', year: 2029, a: '**October suits you both best.**' },
        { q: 'Which days?', month: '2029-10', year: 2029 },
      ],
    ],
    [
      'the same in Korean, with a window of two months',
      [
        {
          q: '저희 언제 결혼하면 좋을까요?',
          a: '**2028년이 가장 좋아요.** 2024년부터 지나온 무게가 이때 풀려요.',
        },
        {
          q: '몇 월이 좋아요?',
          year: 2028,
          a: '**달을 고른다면 8월 초부터 9월 초까지를 먼저 권해요.**\n\n6월과 11월은 피하세요.',
        },
        { q: '그럼 며칠이 좋아요?', month: '2028-8 2028-9', year: 2028 },
      ],
    ],
    [
      'years behind come after years ahead; ages are not years',
      [
        {
          q: 'When will I meet someone?',
          a: 'After a quiet stretch since 2023, 2030 stands out most, when you are 38.',
        },
        { q: 'And in June?', month: '2030-6', year: 2030 },
      ],
    ],
    [
      'a when-question about the past',
      [
        { q: 'When did my luck turn?', a: '**2019**, when the pressure let go.' },
        { q: 'Which month?', year: 2019 },
      ],
    ],
    [
      'the year of birth in an answer is not a year to go on with',
      [
        { q: 'When will it get easier?', a: 'You were born in 1992 with a lot of Water.' },
        { q: 'And in June?', month: '2027-6' },
      ],
    ],
    [
      'two years compared: both tables, and the answer decides the month',
      [
        {
          q: 'Is 2029 or 2031 better for the wedding?',
          a: '**2031 is the better one.**',
          year: [2029, 2031],
        },
        { q: 'And June?', month: '2031-6', year: [2029, 2031] },
      ],
    ],
    [
      'the month the customer named stays, whatever the answer recommends',
      [
        {
          q: 'Is June 2029 a good month to marry?',
          a: '**June 2029 works, though September 2029 is stronger.**',
          month: '2029-6',
          year: 2029,
        },
        { q: 'Which days are best?', month: '2029-6', year: 2029 },
      ],
    ],
    [
      'a question that did not ask when: a year in the answer changes nothing',
      [
        { q: 'How is my career?', a: 'You have carried a lot since 2024, and 2031 opens a door.' },
        { q: 'How is March?', month: '2027-3' },
      ],
    ],
  ])('%s', (_, turns) => {
    expect(read(turns)).toEqual(expected(turns))
  })

  it('a day without a month and without a chat before it: the next such day', () => {
    const months = (q: string, today = '2026-12-26') =>
      pickDetailMonths([q], { birthYear: BIRTH, today }).map((m) => `${m.year}-${m.month}`)
    expect(months('Is the 15th a good day to sign?')).toEqual(['2027-1'])
    expect(months('15일에 계약해도 돼요?')).toEqual(['2027-1'])
    expect(months('Is the 31st ok?', '2027-04-05')).toEqual(['2027-5'])
    for (const q of [
      'What does the 7th house say?',
      'Is it the 2nd marriage that lasts?',
      '3일 뒤에 면접이에요',
      '10일 동안 여행 가요',
      '100일 기념일이에요',
      'Which days are good this week?',
      '5월 3일에 태어났어요',
      '생일은 23일이에요',
      'I was born on the 3rd of May',
    ])
      expect(months(q), q).toEqual([])
  })

  it('"next March" is the next one from today, whatever year the chat was about', () => {
    const months = (...turns: string[]) =>
      pickDetailMonths([...turns].reverse(), { birthYear: BIRTH, today: '2026-12-26' }).map(
        (m) => `${m.year}-${m.month}`
      )
    expect(months('Is October 2028 good?', "How's next March?")).toEqual(['2027-3'])
    expect(months('Is October 2028 good?', "How's next March?", 'And April?')).toEqual(['2027-4'])
    expect(months('Is October 2028 good?', 'And this coming March?')).toEqual(['2027-3'])
    expect(months('2028년 10월은요?', '돌아오는 3월은요?')).toEqual(['2027-3'])
    expect(months('Is October 2028 good?', 'And March?')).toEqual(['2028-3'])
  })

  it('reads four earlier questions, and an answer only where the question left the time open', () => {
    const say = (role: string, content: string) => ({ role, content })
    const earlier = [
      say('user', 'one'),
      say('user', 'When will I marry?'),
      say('assistant', '2029.'),
      say('user', 'How is 2031?'),
      say('assistant', 'Good.'),
      say('system', 'not a turn'),
      say('user', '언제나 고마워요'),
      say('assistant', '저도요.'),
      say('user', 'five'),
    ]
    expect(timeTexts('now', earlier)).toEqual([
      'now',
      'five',
      '언제나 고마워요',
      'How is 2031?',
      { text: 'When will I marry?', answer: '2029.' },
    ])
    expect(timeTexts('now', [])).toEqual(['now'])
  })
})

describe('a year in two digits', () => {
  const read = (...turns: string[]) => {
    const texts = [...turns].reverse()
    const years = pickDetailYears(texts, {
      birthYear: 1987,
      currentYear: NOW,
      isCovered: () => false,
    })
    const months = pickDetailMonths(texts, { birthYear: 1987, today: '2026-12-26' })
    return [...years, ...months.map((m) => `${m.year}-${m.month}`)]
  }

  it.each([
    ['28년 5월은 어때요?', [2028, '2028-5']],
    ['27년 3월이요', [2027, '2027-3']],
    ['95년 5월에 무슨 일이 있었나요?', [1995, '1995-5']],
    ['28년은 어때요?', [2028]],
    ['28년에 결혼하면 어때요?', [2028]],
    ['28년도 운세는요?', [2028]],
    ['30년 하반기는요?', [2030]],
    ['28, 29년 중에 언제가 좋아요?', [2028, 2029]],
    ["How does May '28 look for the wedding?", [2028, '2028-5']],
    ["June or July '28?", [2028, '2028-6', '2028-7']],
    ["How does '31 look?", [2031]],
    ['What about the summer of ’29?', [2029]],
  ])('%s', (q, named) => {
    expect(read(q)).toEqual(named)
  })

  it('a long pasted text: the question at its end is read', () => {
    expect(read(`${'We talked and talked. '.repeat(1000)}How is May '28 for us?`)).toEqual([
      2028,
      '2028-5',
    ])
  })

  it('the next question stays in that year', () => {
    expect(read('28년 5월은 어때요?', '6월은요?')).toEqual([2028, '2028-6'])
    expect(read("How does May '31 look?", 'And June?', 'And July?')).toEqual([2031, '2031-7'])
  })

  it.each([
    '20년 동안 힘들었어요',
    '27년 만에 만났어요',
    '25년 살았어요',
    '27년이나 걸렸어요',
    '30년은 더 일해야 해요?',
    '앞으로 10년은 어때요?',
    '10년도 더 됐어요',
    '10년에 한 번 온다는데요',
    '15년 차 직장인이에요',
    '88년생이에요',
    '88년 5월 3일에 태어났어요',
    "I love '90s music",
    "He is 5'11 tall",
    "Is '27' my number?",
  ])('no year and no month: %s', (q) => {
    expect(read(q)).toEqual([])
  })
})

describe('typed on a phone, in small letters', () => {
  const months = (q: string) =>
    pickDetailMonths([q], { birthYear: 1990, today: '2026-12-26' }).map(
      (m) => `${m.year}-${m.month}`
    )

  it.each([
    ['is april good for a move?', ['2027-4']],
    ['how is june looking', ['2027-6']],
    ['will august be better?', ['2027-8']],
    ['is march good for a move?', ['2027-3']],
    ['how was march for me', ['2026-3']],
    ['is may a good month to quit', ['2027-5']],
    ['what is may like for work', ['2027-5']],
    ['how about this may?', ['2027-5']],
    ['is march or april better?', ['2027-3', '2027-4']],
    ['How does this coming March look?', ['2027-3']],
  ])('a month: %s', (q, named) => {
    expect(months(q)).toEqual(named)
  })

  it.each([
    'this may be the end of us',
    'what may happen to me',
    'and may i ask one more thing',
    'or may not',
    'my boss may fire me',
    'will march on, is it good?',
    'he is about to march out',
    'does this march matter',
    'me and june broke up',
    'does june like me?',
  ])('a verb or a person: %s', (q) => {
    expect(months(q)).toEqual([])
  })
})

describe('a time they tell about, not ask about', () => {
  const read = (...turns: string[]) => {
    const texts = [...turns].reverse()
    const o = { birthYear: 1990, today: '2026-12-26' }
    return [
      ...pickDetailYears(texts, { ...o, currentYear: NOW, isCovered: () => false }),
      ...pickDetailMonths(texts, o).map((m) => `${m.year}-${m.month}`),
    ]
  }

  it.each([
    'I met him in October. Is he the one?',
    'We met in October 2023. Is he the one?',
    'We met in 2019. Is he the one?',
    'We broke up two years ago. Will he come back?',
    'We broke up in August, will he come back?',
    'We met last year. Should we move in together?',
    'I started a new job in September, will it last?',
    "I can't believe he left me in October",
    'Does it matter that we met in October?',
    "I've been single since August. When will I meet someone?",
    'We have been married since 2015. Will it last?',
    'I met him on the 3rd of October',
    'I quit in March. Was it right?',
    '10월에 만난 사람인데 인연일까요?',
    '10월에 헤어졌는데 다시 만날 수 있을까요?',
    '3월부터 많이 힘들었어요',
    '2023년부터 사귀고 있어요. 결혼할까요?',
    '작년에 만났어요. 인연일까요?',
    '3년 전에 헤어졌는데 다시 만날까요?',
    'Should I marry the man I met in October?',
    'In October we broke up. Will he come back?',
    'I applied for a visa in October, will I get it?',
    'When I was 24 I met my husband. Do we last?',
    'I was 24 years old when we met. Do we last?',
    '2021 was my best year. When is the next one?',
    'We broke up in August. Why do I still miss him?',
    '작년부터 되는 일이 없어요',
    '3월 이후로 연락이 없어요',
    '스물넷에 만난 남편이랑 계속 잘 살까요?',
    '작년에 헤어졌는데 왜 아직도 못 잊을까요?',
    '3년 전에 퇴직하고 집에 있습니다. 아들 가게에 돈을 보태도 되겠습니까?',
  ])('no table for what has been: %s', (q) => {
    expect(read(q)).toEqual([])
  })

  it.each([
    ['Tell me why he left in October', ['2026-10']],
    ['We met in October. What was that month like for us?', ['2026-10']],
    ['We met in 2019. What was that year like for us?', [2019]],
    ['Tell me how I was in 2019', [2019]],
    ['2024 was hell. why?', [2024]],
    ['10월에 헤어진 이유가 뭘까요?', ['2026-10']],
    ['2019년에 만났어요. 그때 저희는 어땠을까요?', [2019]],
    ['I lost my job in 2022. Why?', [2022]],
    ['We broke up in August. What went wrong?', ['2026-8']],
    ['We met in 2019. Why was 2023 so hard?', [2023]],
    ['What was going on when I was 24?', [2014]],
    ['2022년에 너무 힘들었어요. 왜 그랬을까요?', [2022]],
    ['10월에 헤어졌어요. 이유가 뭘까요?', ['2026-10']],
    ['2021년에 창업했다가 접었어요. 뭐가 문제였을까요?', [2021]],
  ])('a question about the past keeps its table: %s', (q, named) => {
    expect(read(q)).toEqual(named)
  })

  it.each([
    ['Should I quit in March?', '2027-3'],
    ['What happens after I quit in March?', '2027-3'],
    ['If he came back in March, would it work?', '2027-3'],
    ['He left me, and I want him back by March', '2027-3'],
    ['I was told the job starts in March', '2027-3'],
    ['We moved the wedding to October', '2027-10'],
    ['I have an interview in February', '2027-2'],
    ['How many good days are left in March?', '2027-3'],
    ['Things went badly in May. Will June be better?', '2027-6'],
    ['He proposed in June and we are marrying in May', '2027-5'],
    ['5월에 결혼하기로 했어요. 괜찮을까요?', '2027-5'],
    ['6월에 만나자고 했어요', '2027-6'],
    ['6월에 식장을 예약했어요', '2027-6'],
    ['5월에 이직했으면 좋겠어요', '2027-5'],
    ['3월에 면접이 있어요', '2027-3'],
    ['We picked October for the wedding. Good?', '2027-10'],
    ['He promised to come back in April', '2027-4'],
    ['Are we destined to marry in May?', '2027-5'],
    ["We're engaged and getting married in June", '2027-6'],
    ['3월부터 이직 준비해도 될까요?', '2027-3'],
  ])('what is still to come keeps its table: %s', (q, month) => {
    expect(read(q)).toEqual([month])
  })

  it.each([
    ['남자친구가 3월에 군대에 가요. 제가 기다릴 수 있을까요?', '며칠이 제일 힘들까요?'],
    ['My lease ends in March. Should I live alone or with my sister?', 'Which day is best?'],
  ])('a month told as background adds no days until they ask for a time: %s', (first, next) => {
    expect(read(first)).toEqual([])
    // 이어서 때를 물으면 그 달을 그대로 찾는다.
    expect(read(first, next)).toEqual(['2027-3'])
  })

  it('the chat stays where it was', () => {
    expect(read('I met him in October. Is he the one?', 'Is May good for a wedding?')).toEqual([
      '2027-5',
    ])
    expect(read('How is 2031?', 'I met him in October.', 'How about May?')).toEqual([
      2031,
      '2031-5',
    ])
    expect(read('How is 2031?', 'We met 3 years ago.', 'And love?')).toEqual([2031])
    // After talk about the past, "and September?" is last September, "will it be better?" the next one.
    expect(read('How was August for us?', 'And September?')).toEqual(['2026-9'])
    expect(read('How was August for us?', 'Will September be better?')).toEqual(['2027-9'])
    expect(read('10월에 만났어요. 인연일까요?', '5월은요?')).toEqual(['2027-5'])
    expect(read('How will the shop I opened in 2024 do in 2027?')).toEqual([2027])
  })
})

describe('June, April and May can be people', () => {
  const months = (q: string, names: string[] = []) =>
    pickDetailMonths([q], { birthYear: 1990, today: '2026-12-26', names }).map(
      (m) => `${m.year}-${m.month}`
    )

  it.each([
    'Will April come back to me?',
    'Is June the one?',
    'Is April in love with me?',
    'Will June ever love me?',
    'Is June my soulmate?',
    'Was April honest with me?',
    'Will June call me?',
    'I keep thinking about June and me.',
    'Is June still mad at me?',
    'Will June and I last?',
  ])('a person: %s', (q) => {
    expect(months(q)).toEqual([])
  })

  it.each([
    ['Is June a good month to move?', '2027-6'],
    ['Will June feel better?', '2027-6'],
    ['Is June still good?', '2027-6'],
    ['Will April bring love?', '2027-4'],
    ['How will April go?', '2027-4'],
    ['Will I meet someone in June?', '2027-6'],
  ])('a month: %s', (q, month) => {
    expect(months(q)).toEqual([month])
  })

  it.each([
    'Is June the right person for me?',
    'What about June?',
    'How is June with money?',
    'How do I talk to June?',
    'What scares me is life after June.',
  ])('one of the two is called June: %s', (q) => {
    expect(months(q)).toEqual(['2027-6'])
    expect(months(q, ['Sam', 'June Lee'])).toEqual([])
  })

  it.each([
    ['Should June and I move in June?', '2027-6'],
    ['How is June 2028 for us?', '2028-6'],
    ['Is June 5 a good day?', '2027-6'],
    ['Do we wait until next June?', '2027-6'],
    ['Is April a good month for June?', '2027-4'],
  ])('one of the two is called June, and a month is named: %s', (q, month) => {
    expect(months(q, ['Sam', 'June Lee'])).toEqual([month])
  })
})

describe('askedYearView — a question about a whole year or its months', () => {
  const view = (t: string | string[], today = '2026-12-26') =>
    askedYearView(typeof t === 'string' ? [t] : t, { birthYear: 1988, today })
  it.each([
    ['2027년을 월별로 봐 주세요', 2027],
    ['내년은 어때요?', 2027],
    ['Can you go through next year month by month?', 2027],
    ['How is 2028 for us?', 2028],
    ['그럼 몇 월이 좋아요?', 'ahead'],
    ['Which months are best?', 'ahead'],
    ['한 해를 통째로 보고 싶어요', 'ahead'],
    ['Show me the whole year please', 'ahead'],
    ['월별로 알고 싶어요. 언제가 힘들까요?', 'ahead'],
    ['I got laid off in October. Can you walk me through all of 2027, month by month?', 2027],
  ])('%s', (q, expected) => {
    expect(view(q)).toBe(expected)
  })
  it.each([
    ['one month is named', '2027년 3월은 어때요?'],
    ['one month is named', 'What about March 2027?'],
    ['the past', '2019년에는 왜 힘들었을까요?'],
    ['the past', 'I moved in 2019. Was it a mistake?'],
    ['the past', '1년 전에 헤어졌어요'],
    ['the past', '진단을 받은 지 1년이 됐어요. 모셔도 될까요?'],
    ['a length', '1년 더 해 보고 싶어요'],
    ['told, not asked', '올해 시험을 망쳤어요. 한 번 더 봐도 될까요?'],
    ['told, not asked', 'I lost my job this year. Should I change field?'],
    ['a habit', '매달 적자예요'],
    ['a habit', 'We fight every month'],
    ['when, not how the months compare', '언제 결혼해요?'],
    ['a choice between two years', 'Is it 2027 or 2028?'],
  ])('%s: %s → nothing', (_, q) => {
    expect(view(q)).toBeNull()
  })
  it('this year late in December is the twelve months ahead; in June it is this year', () => {
    expect(view('올해는 어때요?')).toBe('ahead')
    expect(view('올해는 어때요?', '2026-06-01')).toBe(2026)
  })
  it('without picked times (astrology only) a plain "when" is the twelve months ahead', () => {
    const when = (q: string) =>
      askedYearView([q], { birthYear: 1956, today: '2026-12-26', whenToo: true })
    expect(when('When would be a good time to sell the house?')).toBe('ahead')
    expect(when('집은 언제 내놓는 게 좋을까요?')).toBe('ahead')
    expect(when('When will I get married?')).toBeNull()
    expect(when('언제 결혼해요?')).toBeNull()
    expect(when('Is March 2027 a good time?')).toBeNull()
    expect(when('Should I go?')).toBeNull()
    expect(view('When would be a good time to sell the house?')).toBeNull()
  })
  it('a follow-up about months keeps the year asked about just before', () => {
    expect(view(['그럼 몇 월이 좋아요?', '2028년은 어때요?'])).toBe(2028)
  })
})

describe('yearsAskedFor — the years a question names, this year only when it is asked about', () => {
  it.each<[string, number[]]>([
    ['내년 운세 어때?', [2027]],
    ['올해는 어떤 해야?', [2026]],
    ['What will 2028 and 2030 be like?', [2028, 2030]],
    ['How is this year for me?', [2026]],
    ['올해 시험을 망쳤어요. 한 번 더 봐도 될까요?', []],
    ['I lost my job this year. Should I change field?', []],
    ['언제 결혼해요?', []],
  ])('%s → %j', (text, years) => {
    expect(yearsAskedFor(text, { birthYear: BIRTH, currentYear: NOW })).toEqual(years)
  })
})

describe('ASKS_WHEN — a question about when, with or without a question mark', () => {
  it.each(['when', 'ok when', 'and when...', 'when tho', 'when please', 'When?'])('%s', (text) =>
    expect(ASKS_WHEN.test(text)).toBe(true)
  )
  it.each(['call me when he comes back', 'I feel better when I walk'])('not: %s', (text) =>
    expect(ASKS_WHEN.test(text)).toBe(false)
  )
  it('the year after the one asked about just before', () => {
    const opts = { birthYear: BIRTH, currentYear: NOW }
    expect(yearsAskedFor('그 다음 해는?', { ...opts, last: 2028 })).toEqual([2029])
    expect(yearsAskedFor('그 다음 해는?', opts)).toEqual([])
  })
})
