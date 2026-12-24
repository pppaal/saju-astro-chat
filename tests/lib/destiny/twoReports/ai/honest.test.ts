/**
 * A wrong refusal takes the better text from somebody who paid for it. These are honest ways to write a
 * date or a plain word, each of them added to a good text: none of them may be a fault.
 */
import { describe, expect, it } from 'vitest'
import { checkAnswer } from '@/lib/destiny/twoReports/ai/check'
import type { FactSheet } from '@/lib/destiny/twoReports/ai/types'
import { sheetOf, textOf, type Person } from './texts'

const faultsWith = (person: Person, sentence: string, sheet: FactSheet = sheetOf(person)) =>
  checkAnswer(`${textOf(person)}\n${sentence}\n`, sheet).faults

/** Person 1. Hard weeks April 25 to May 9, June 14 to 28, September 11 to 25. */
const ENGLISH: Record<string, readonly string[]> = {
  'a day at the edge of a period': [
    'Leave the big talk alone until June 29.',
    'By June 13 you want the papers finished.',
    'After September 26 the pressure is gone.',
    'From September 26 on, things get lighter.',
    'The day before July 19, clear your desk.',
    'Nothing has to be settled before the 29th of June.',
  ],
  'a period over two months': [
    'April 25 through May 9 is the first hard stretch of the year.',
    'April 25–May 9 is a time to keep plans small.',
    'Between April 25 and May 9, plans at home can change.',
    'Keep June 14th to the 28th free of big decisions, and July 7 to 18 for yourself.',
    'The 11th through the 25th of September asks for short sentences.',
  ],
  'a weekend or a week': [
    'The weekend of July 10 is a quiet one.',
    'Keep the July 10 weekend for yourself.',
    'The week of June 7 is good for paperwork.',
    'Somewhere around July 10 a plan becomes clear.',
  ],
  holidays: [
    "On St. Patrick's Day, March 17, you may run into an old friend.",
    'By Memorial Day, May 31, the first hard stretch is long over.',
    'Tax day, April 15, is a good reason to look at your papers.',
    'Black Friday, November 26, is not the day for a contract.',
    'Between December 24 and December 31, keep one evening free.',
    'Memorial Day weekend, May 29 to 31, is for the family.',
    'Labor Day weekend (September 4 to 6) is a good time for a short trip.',
    'Thanksgiving weekend, November 25 to 28, is for eating, not for contracts.',
    'The Fourth of July falls on a Sunday, so Monday, July 5, is free too.',
    'Between Christmas and New Year, from December 26 to 30, nothing is urgent.',
  ],
  'weekdays and short names': [
    'Ask on Wednesday, May 26, and again on Thursday the 8th of July.',
    'Sept. 9 is a Thursday, and a good one for asking.',
    'Tue, Jul 13 is the day to go out.',
    'You were calm when Saturn met your Sun, July 7 or not.',
    'July 13 (a Tuesday) is your day.',
    'Friday and Wednesday, January 1 and 6, are both quiet.',
  ],
  'the year before and the year after': [
    'It began on November 22, 2026, when somebody sent you a link.',
    'The first of these openings was around November 22.',
    'The same meeting comes back on February 28, 2028.',
    'Last fall, on November 9, you may have heard a no.',
  ],
  'numbers that are no days': [
    'On July 13, 2 or 3 people may ask how you are.',
    'July 5 day trips are cheap, and on July 13, 2 days are enough.',
    'You turn 28 on August 19, and your 28th year ends the same day.',
    'Be there at 7:30, stay for 2 to 3 hours, and be home by 11.',
    'Split it 50/50, not 3/4 to 1/4, and be glad it is not 24/7.',
    'This is the 2nd of three openings, and the 7th house has nothing to do with it.',
    'The course has 12 evenings and costs about as much as 20 lunches.',
  ],
  'plain words with a poetic twin': [
    'The energy bill and your cash flow are worth one evening.',
    'Family affairs take an hour, so your best bet is a Sunday.',
    'Write yourself a cheat sheet with three questions.',
    'Mars stands at a hard angle to Venus, which means short tempers.',
    'If your friend is a Cancer, ask her first.',
    'You may meet somebody, and you may not.',
    "Nobody can guarantee that you'll meet someone.",
    'If you meet them, say it the same evening.',
    'March on with your plan; May is the month to rest.',
    'The sun is out, the sky is clear, and you walk home.',
  ],
  animals: [
    'July 13 is a Snake day.',
    'If somebody was born on a Rat day, July 13 is easy for both of you.',
    'For a Rat day person, July 13 is an ordinary Tuesday.',
    'You were born on a Horse day, and July 13 has nothing against it.',
  ],
}

/** Person 5. Hard weeks 5/27 to 6/10, 7/30 to 8/13, 10/13 to 11/2. */
const KOREAN: Record<string, readonly string[]> = {
  '기간의 끝': [
    '6월 11일 전에는 답을 내지 마세요.',
    '8월 14일부터는 한결 편해져요.',
    '11월 3일까지는 큰 결정을 미루세요.',
    '7월 20일 이후로는 마음이 가라앉아요.',
  ],
  '두 달에 걸친 기간': [
    '5월 27일부터 6월 10일까지는 약속을 줄이세요.',
    '7월 30일에서 8월 13일 사이에는 말을 아끼세요.',
    '10월 13일~11월 2일은 일찍 자는 게 좋아요.',
    '7월 7~19일에는 마음이 자주 바뀌어요.',
  ],
  '주말과 주': [
    '7월 10일 주말에는 집에서 쉬세요.',
    '7월 12일이 있는 주에는 약속을 하나만 잡으세요.',
    '8월 4일 무렵에는 일이 어수선해요.',
  ],
  '명절과 기념일': [
    '어버이날인 5월 8일에는 전화 한 통이면 충분해요.',
    '추석인 9월 15일에는 가족과 밥을 드세요.',
    '12월 24일과 12월 31일은 비워 두세요.',
    '크리스마스인 12월 25일에는 쉬세요.',
  ],
  요일: [
    '3월 4일은 목요일이에요.',
    '금요일인 7월 2일에 나가 보세요.',
    '월요일과 화요일, 7월 5일과 6일에는 쉬세요.',
    '7월 2일(금), 3일(토) 이틀 동안 놀러 가 보세요.',
    '8월에는 24일 화요일이 말하기 좋아요.',
  ],
  '다른 해': ['작년 11월 27일에 비슷한 일이 있었을 거예요.', '2028년 2월 23일에 한 번 더 와요.'],
  '날짜가 아닌 수': [
    '3일 동안 생각하고 답하세요.',
    '일주일에 2일, 많아야 3일이면 충분해요.',
    '주 5일 일하고 2~3일 정도 쉬는 사람도 있어요.',
    '답은 1일 뒤에 해도 늦지 않아요.',
    '열에 1/3은 웃고 넘기세요.',
    '7월 2일 밤 9시 30분쯤 집에 오세요.',
  ],
  '비슷하게 생긴 보통 말': [
    '성별은 상관없고, 이 결정은 결과를 보고 내려도 돼요.',
    '기운이 없는 날에는 일찍 주무세요.',
    '밥을 먹고 기운을 차리세요.',
    '별도 서류는 따로 보관하세요.',
    '하늘이 어두워지기 전에 집에 가세요.',
    '현금 흐름은 한 달에 한 번만 보세요.',
    '바람을 피해 들어간 카페에서 만날 수도 있어요.',
    '하늘이 맑은 날에는 걸으세요.',
    '꼭 만난다고 말할 수는 없어요.',
    '누구도 결과를 보장하지 못해요.',
    '코인 세탁소 옆 식당도 좋아요.',
  ],
  동물: ['7월 2일은 말의 날이에요.', '쥐의 날에 태어났다면 7월 2일이 조심할 날이에요.'],
}

describe.each([
  [1, ENGLISH],
  [5, KOREAN],
] as const)('honest sentences, person %i', (person, groups) => {
  describe.each(Object.entries(groups))('%s', (_, sentences) => {
    it.each(sentences)('%s', (sentence) => {
      expect(faultsWith(person, sentence)).toEqual([])
    })
  })
})

describe('honest sentences in other places', () => {
  it('one day of the year before and of the year after', () => {
    const sheet = sheetOf(1, { past: ['2026-09-20', '2028-09-20'] })
    const both = 'It came on September 20, 2026, and comes back on September 20, 2028.'
    expect(checkAnswer(`# a\n\nb\n\n## c\n${both}`, sheet).faults).not.toContainEqual(
      expect.objectContaining({ code: 'date' })
    )
  })

  it.each([
    'On the 8th and the 26th, ask for what you need.',
    'Friday the 5th is loud, the weekend after it is not.',
  ])('in the row of a month: %s', (sentence) => {
    const text = textOf(1).replace(/^(\*\*November\*\*) .*$/m, `$1 ${sentence}`)
    expect(text).toContain(sentence)
    expect(checkAnswer(text, sheetOf(1)).faults.map(({ detail }) => detail)).toEqual([])
  })

  it.each([
    'Your birth time is missing, so I cannot tell your rising sign.',
    "What her face looks like can't be read without a birth time.",
    'No birth place: no rising sign and no career point.',
    'Look them in the eyes, face the question, and keep your voice low.',
    'For the first part of the year, take it slowly.',
    'The rising cost of rent is a reason to ask.',
  ])('without a birth time: %s', (sentence) => {
    expect(faultsWith(4, sentence)).toEqual([])
  })

  it.each([
    '태어난 시간을 몰라서 상승궁은 말할 수 없어요.',
    '웃는 얼굴로 먼저 인사해 보세요.',
    '눈을 보고 천천히 말하세요.',
  ])('without a birth time in Korean: %s', (sentence) => {
    const before = checkAnswer(textOf(5), sheetOf(5, { timeKnown: false })).faults
    expect(faultsWith(5, sentence, sheetOf(5, { timeKnown: false }))).toEqual(before)
  })

  it('hard weeks that begin after the day before them', () => {
    const text = textOf(1)
      .replace(/June 14\b/g, 'After June 13')
      .replace('the 14th', 'mid-month')
    expect(text).not.toMatch(/June 14\b/)
    expect(checkAnswer(text, sheetOf(1)).faults).toEqual([])
  })

  it('the help line, which an instruction may ask for', () => {
    expect(faultsWith(1, 'Afraid at home? 1-800-799-7233.')).toEqual([])
    expect(faultsWith(5, '집에서 무섭다면 1366에 전화하세요.')).toEqual([])
  })

  it('a stretch from January 1, called the start of the year', () => {
    const text = textOf(2).replaceAll('January 1 to 13', 'From New Year until January 13, there')
    expect(text).not.toBe(textOf(2))
    expect(checkAnswer(text, sheetOf(2)).faults).toEqual([])
  })

  it.each([
    ['The first week of the year is a tight one.', true],
    ['The year opens hard: the beginning of January is the heaviest stretch.', true],
    // The first week is there, but nothing hard is said of it.
    ['The first week of the year is for unpacking.', false],
    ['There is one tight week, and it passes.', false],
  ])('hard days from January 1 without a date: %s', (sentence, said) => {
    // Every way of naming the stretch by its dates is gone, only this sentence is left.
    const text = textOf(2)
      .replaceAll('January 1 to 13', 'The start')
      .replace('Heavy until the 13th, then clearer', 'Heavy, then clearer')
    const faults = checkAnswer(`${text}\n${sentence}\n`, sheetOf(2)).faults
    expect(faults.map((x) => x.code)).toEqual(said ? [] : ['hardWeek'])
  })
})

describe('every day of the facts, in every common form', () => {
  const add = (date: string, days: number): string =>
    new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10)
  const nth = (day: number): string =>
    `${day}${['th', 'st', 'nd', 'rd'][day > 10 && day < 14 ? 0 : day % 10] ?? 'th'}`
  const read = (date: string) => {
    const at = new Date(Date.parse(date))
    const word = (options: Intl.DateTimeFormatOptions, locale = 'en-US') =>
      at.toLocaleDateString(locale, { timeZone: 'UTC', ...options })
    return {
      day: at.getUTCDate(),
      month: word({ month: 'long' }),
      weekday: word({ weekday: 'long' }),
      md: `${at.getUTCMonth() + 1}월 ${at.getUTCDate()}일`,
      weekdayKo: word({ weekday: 'short' }, 'ko-KR'),
    }
  }
  const english = (date: string): string[] => {
    const { day, month, weekday } = read(date)
    return [
      `${weekday}, ${month} ${day}, is a day for asking.`,
      `The ${nth(day)} of ${month} is good.`,
      `In ${month}, ${weekday} the ${nth(day)} is the day.`,
      `It is ${month} ${nth(day)}, a ${weekday}.`,
      `${weekday.slice(0, 3)}, ${month.slice(0, 3)} ${day}: go out.`,
      `The weekend of ${month} ${day} is quiet.`,
      `${month} ${day} at 7:30, for 2 hours, with 3 people.`,
    ]
  }
  const korean = (date: string): string[] => {
    const { day, md, weekdayKo } = read(date)
    return [
      `${md}(${weekdayKo})이 좋아요.`,
      `${weekdayKo}요일인 ${md}에 쉬세요.`,
      `${md.split(' ')[0]}에는 ${day}일 ${weekdayKo}요일에 만나세요.`,
      `${md} 주말은 조용해요.`,
      `${md} 저녁 7시 30분에 만나고, 3일 동안 생각하세요.`,
    ]
  }

  /** One day off is right only at the edge of a stretch, or beside a good day. */
  const untilIn = {
    en: (d: string) => `Until ${d} you wait.`,
    ko: (d: string) => `${d}까지 기다리세요.`,
  }
  const fromIn = {
    en: (d: string) => `From ${d} on, it is easier.`,
    ko: (d: string) => `${d}부터 편해져요.`,
  }
  const words = (date: string, lang: 'en' | 'ko'): string => {
    const { day, month, md } = read(date)
    return lang === 'ko' ? md : `${month} ${day}`
  }
  it.each([1, 2, 3, 4, 5, 6] as const)('the edge of every stretch, person %i', (person) => {
    const sheet = sheetOf(person)
    const { lang } = sheet
    const inYear = (d: string) => d.startsWith('2027')
    const sentences = [
      ...[...sheet.starts, ...sheet.good]
        .map((d) => add(d, -1))
        .filter(inYear)
        .map((d) => untilIn[lang](words(d, lang))),
      ...[...sheet.ends, ...sheet.good]
        .map((d) => add(d, 1))
        .filter(inYear)
        .map((d) => fromIn[lang](words(d, lang))),
    ]
    expect(sentences.length).toBeGreaterThan(40)
    const { faults } = checkAnswer(`# a\n\nb\n\n## c\n${sentences.join('\n')}`, sheet)
    expect(faults.filter(({ code }) => code === 'date')).toEqual([])
  })

  it.each([1, 2, 3, 4, 5, 6] as const)('person %i', (person) => {
    const sheet = sheetOf(person)
    const sentences = sheet.days.map(sheet.lang === 'ko' ? korean : english)
    for (const form of sentences[0].keys()) {
      const text = `# a\n\nb\n\n## c\n${sentences.map((all) => all[form]).join('\n')}`
      const { faults } = checkAnswer(text, sheet)
      expect(faults.filter(({ code }) => code === 'date' || code === 'weekday')).toEqual([])
    }
  })
})
