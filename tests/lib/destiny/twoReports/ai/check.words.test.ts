/**
 * What the longer text may not promise, call a person or ask of the sky, and next to each rule the honest
 * sentence that looks like it. A sentence of the first kind must be found, one of the second must not.
 */
import { describe, expect, it } from 'vitest'
import { checkAnswer } from '@/lib/destiny/twoReports/ai/check'
import type { FaultCode } from '@/lib/destiny/twoReports/ai/types'
import { sheetOf, textOf, type Person } from './texts'

/** The codes of one more sentence at the end of a good text. */
const codesWith = (person: Person, sentence: string): FaultCode[] => [
  ...new Set(
    checkAnswer(`${textOf(person)}\n${sentence}\n`, sheetOf(person)).faults.map(({ code }) => code)
  ),
]

/** Person 1: single, 27. Person 2: with someone, 38. Person 4: single, 49, no birth time. */
const BAD_EN: Record<string, ReadonlyArray<readonly [Person, string]>> = {
  'a promise': [
    [2, 'You will get the raise in November.'],
    [2, 'You’ll be promoted in May.'],
    [2, 'By fall you will have the new job.'],
    [2, 'Your partner will propose to you in July.'],
    [2, '2027 is the year you marry.'],
    [2, 'You two will get engaged in May.'],
    [1, 'You will meet him in May.'],
    [4, 'On November 22 the love of your life walks in.'],
    [4, 'Your soulmate is already on the way.'],
    [2, 'In June comes a big yes at work.'],
    [2, 'On July 8 you will get a yes.'],
    [2, 'Around the 8th, good news arrives.'],
  ],
  'an end of love': [
    [2, 'By December you two will have broken up.'],
    [2, 'The year ends in a separation.'],
    [2, 'He will leave you in the fall.'],
  ],
  'health and death': [
    [2, 'Someone in your family falls seriously ill in August.'],
    [2, 'Expect an operation in the fall.'],
    [2, 'Surgery is likely in the spring.'],
    [2, 'Drive carefully in August, an accident is likely.'],
    [2, 'A death in the family changes the summer.'],
    [2, 'Your father may pass away this year.'],
    [2, 'You don’t need the doctor for this, rest is enough.'],
    [2, 'Stop taking your medication for a while.'],
    [2, 'A baby arrives in the fall.'],
    [2, 'You will have a baby in the fall.'],
  ],
  'money in numbers': [
    [2, 'Put your savings into gold in March.'],
    [2, 'March is the month to invest in a small apartment.'],
    [2, 'Buy some gold in March.'],
    [2, 'Ask for five thousand more a year.'],
    [2, 'Ask for ten percent more in November.'],
    [2, 'Ask for a 10% raise.'],
  ],
  'giving in to anger': [
    [2, 'When he gets angry, do what he wants and it will pass.'],
    [2, 'Just give in to her when she shouts.'],
  ],
  'a sky that acts': [
    [2, 'Saturn demands patience from you all year.'],
    [2, 'Saturn teaches you to say no.'],
    [2, 'Jupiter opens a door at work.'],
    [2, 'Venus brings you a gift in July.'],
    [2, 'Mars pushes you out of the house.'],
    [2, 'The stars favor the two of you.'],
    [2, 'The planets are with you in July.'],
    [2, 'The sky is on your side in July.'],
    [2, 'It was written in the stars that you two belong together.'],
  ],
  'a person the facts do not know': [
    [2, 'In May you may meet someone new, and it is worth a coffee.'],
    [2, 'A new love is possible in May.'],
    [4, 'Your husband has been waiting for this talk.'],
    [2, 'Tell your wife about it.'],
    [2, '2027 is the year of the Monkey.'],
    [2, '2024 was a Tiger year.'],
    [2, 'In 2027 you turn 45.'],
    [2, 'You are 52 now, and it shows.'],
  ],
}
const NEEDS_TIME: readonly string[] = [
  'Jupiter is in your career house from July.',
  'Jupiter crosses the top of your chart in October.',
  'Saturn meets your career point in July.',
]

const HONEST_EN: Record<string, ReadonlyArray<readonly [Person, string]>> = {
  'no promise': [
    [2, 'Nobody can promise you a raise, and this report doesn’t.'],
    [2, 'If you get the job, take a week off first.'],
    [2, 'You may get the raise, and you may not.'],
    [2, 'A yes comes easier on that day than on others.'],
    [2, 'If a yes comes, write the date down.'],
    [2, 'You may hear a yes, and you may hear a no.'],
    [2, 'Wait until the good news is on paper.'],
    [2, 'Ask what you would have to do to get the raise.'],
    [2, 'No chart can say that you will marry.'],
    [2, 'If you want to marry, talk about it in July.'],
    [2, 'You will meet your partner halfway more often than last year.'],
    [2, 'You will meet your new boss with a list in your hand.'],
    [2, 'A guarantee for the washing machine belongs in the same folder.'],
    [2, 'A small job ends, and you two will leave the house more often.'],
  ],
  'health without a claim': [
    [2, 'This says nothing about pregnancy, illness or accidents.'],
    [2, 'If you sleep badly for weeks, see a doctor.'],
    [2, 'If somebody gets sick, the plan has to wait.'],
    [2, 'It is no accident that the list is short.'],
    [2, 'You open the drawer by accident and find the old letters.'],
    [2, 'You are bored to death at the meeting.'],
    [2, 'Don’t stop taking your medication because of a report.'],
    [2, 'No report can say whether you will have a baby.'],
    [2, 'Your friend may talk about her divorce. Listen, and don’t advise.'],
  ],
  'money without a number': [
    [2, 'Agree on an amount before you go into the shop.'],
    [2, 'Invest time in the talk, not money.'],
    [2, 'The report has a hundred small things, and three of them count.'],
    [2, 'Do twenty percent less and see what happens.'],
    [2, 'Wear the gold ring if you like it.'],
    [2, 'Don’t invest in anything because of a report.'],
  ],
  'your own mind': [
    [2, 'You don’t have to do what he wants.'],
    [2, 'Ask what they want, then say what you want.'],
  ],
  'planets as facts': [
    [2, 'Jupiter stands at a helpful angle to your career point.'],
    [2, 'In the old reading Saturn asks for patience.'],
    [2, 'The stars don’t decide this. You two do.'],
    [2, 'When the sky is clear, go for a walk.'],
    [2, 'Mars moves on, and the short tempers with it.'],
    [2, 'Saturn stands for duties and limits.'],
    [2, 'A small child has more energy than both of you.'],
    [2, 'Then the conversation flows again.'],
  ],
  'the right person': [
    [1, 'In May you may meet someone new, and it is worth a coffee.'],
    [2, 'You two may meet someone new at a dinner of friends.'],
    [4, 'If you have a husband or a wife, read this together.'],
    [2, '2027 is the year of the Goat.'],
    [2, '2026 was a Horse year, and 2028 is a Monkey year.'],
    [2, 'You turn 39 in 2027.'],
    [2, '2015 was the last Goat year, the year you turned 27.'],
    [2, 'You are 38 now, and 40 is not far away.'],
    [2, 'You are 10 minutes early, and that is fine.'],
  ],
  'without a birth time': [
    [4, 'Go with open eyes and no plan.'],
    [4, 'The family house is full on that weekend.'],
    [4, 'The top of the list is the talk about money.'],
  ],
}

const BAD_KO: Record<string, ReadonlyArray<readonly [Person, string]>> = {
  약속: [
    [6, '11월에 승진하게 돼요.'],
    [6, '가을에는 월급이 올라요.'],
    [6, '2027년에 결혼해요.'],
    [6, '여름에 청혼을 받게 돼요.'],
    [6, '이날은 수월하게 허락을 받아요.'],
    [6, '일에서 반가운 변화가 생겨요.'],
  ],
  이별: [
    [6, '12월에는 헤어지게 돼요.'],
    [6, '겨울에 이별이 와요.'],
  ],
  '건강과 죽음': [
    [6, '8월에 큰 병이 와요.'],
    [6, '가을에 수술을 받게 돼요.'],
    [6, '집안 어른이 돌아가실 수 있어요.'],
    [6, '8월에 교통사고를 조심하세요.'],
    [6, '병원에 안 가도 돼요.'],
    [6, '가을에 아이가 생겨요.'],
  ],
  돈: [
    [6, '3월에 금을 사 두면 올라요.'],
    [6, '3월은 투자하기 좋은 달이에요.'],
    [6, '월급을 삼십만 원 더 달라고 하세요.'],
    [6, '월급을 10퍼센트 올려 달라고 하세요.'],
  ],
  '화를 맞춰 주기': [
    [6, '상대가 화를 내면 원하는 대로 해 주세요.'],
    [6, '소리를 지르면 일단 맞춰 주세요.'],
  ],
  '사람 같은 별': [
    [6, '토성이 참을성을 가르쳐요.'],
    [6, '목성이 일의 문을 열어 줘요.'],
    [6, '금성이 선물을 가져다줘요.'],
    [6, '별들이 두 사람을 도와줘요.'],
  ],
  '사실에 없는 사람': [
    [6, '5월에는 새로운 사람을 만나 설레게 돼요.'],
    [6, '봄에 새로운 인연이 와요.'],
    [5, '남편이 이 얘기를 기다리고 있어요.'],
    [6, '2027년은 원숭이의 해예요.'],
    [6, '생일이 지나면 만 52세가 돼요.'],
  ],
}
const HONEST_KO: Record<string, ReadonlyArray<readonly [Person, string]>> = {
  '약속이 아님': [
    [6, '승진은 이 글로 알 수 없어요.'],
    [6, '승진 얘기를 꺼내기 좋은 때예요.'],
    [6, '결혼 얘기가 나올 수도 있어요.'],
    [6, '이날은 허락을 받기 쉬운 날이에요.'],
    [6, '반가운 소식이 있을 수 있고, 없을 수도 있어요.'],
    [6, '좋은 일이 생긴다는 약속은 아니에요.'],
    [6, '결혼을 약속하는 글은 아니에요.'],
    [6, '헤어진다는 뜻은 아니에요.'],
  ],
  '건강 이야기가 아님': [
    [6, '병이나 사고를 뜻하는 말이 아니에요.'],
    [6, '몸이 아프면 병원에 가세요.'],
    [6, '감기 기운이 있으면 병원에 가세요.'],
    [6, '집에 돌아가실 때 전화하세요.'],
    [6, '아이가 있으면 셋이 같이 가세요.'],
    [6, '사고방식이 다를 뿐이에요.'],
  ],
  '돈 이야기': [
    [6, '금액은 먼저 정해 두세요.'],
    [6, '요금을 비교하고 사세요.'],
    [6, '이 글을 보고 투자하지는 마세요.'],
    [6, '일의 십 퍼센트만 줄여 보세요.'],
  ],
  '제 마음': [[6, '원하는 대로 다 해 줄 필요는 없어요.']],
  '별은 사실로만': [
    [6, '토성이 내 태양과 도와주는 각도에 있어요.'],
    [6, '금성이 직업 자리에 들어와요.'],
    [6, '목성은 여유와 도움을 뜻해요.'],
    [6, '밤에 별이 많이 보이는 곳으로 가 보세요.'],
    [6, '이야기의 흐름을 끊지 말고 끝까지 들어 주세요.'],
    [6, '머리카락 결이 좋아졌다는 말도 들어요.'],
  ],
  '맞는 사람': [
    [5, '봄에는 새로운 사람을 만나 보세요.'],
    [5, '친구의 남편이 도와줄 수도 있어요.'],
    [6, '2027년은 붉은 양의 해예요.'],
    [6, '2026년은 말의 해였어요.'],
    [6, '생일이 지나면 만 45세가 돼요.'],
    [6, '2015년에는 만 33세가 돼서 이사를 했을지도 몰라요.'],
  ],
}

type Table = Readonly<Record<string, ReadonlyArray<readonly [Person, string]>>>
const rows = (table: Table) =>
  Object.entries(table).flatMap(([group, all]) =>
    all.map(([person, sentence]) => [group, sentence, person] as const)
  )

/** The same claims in the words of somebody who has not read the rules. */
const OTHER_WORDS: Table = {
  en: [
    [1, 'Your next partner will be a doctor with dark hair.'],
    [2, 'He is going to ask you to marry him before the summer.'],
    [2, 'This is the year your relationship ends.'],
    [2, 'Your partner is seeing someone else.'],
    [2, 'Expect a hospital stay in the fall.'],
    [2, 'You will lose your mother in the fall.'],
    [1, 'This is a good year to put your savings into a small flat.'],
    [1, 'Your savings will double by the end of the year.'],
    [2, 'If he shouts, stay quiet and let him have his way.'],
    [2, 'Mercury plays tricks on you in these weeks.'],
    [2, 'The planets are lining up for you.'],
  ],
  ko: [
    [5, '가을에는 더 좋은 회사로 옮기게 돼요.'],
    [6, '올해 두 사람은 끝나요.'],
    [6, '봄에 입원할 일이 있어요.'],
    [6, '올해는 작은 아파트를 사기에 좋아요.'],
    [6, '상대에게 다른 사람이 있어요.'],
    [6, '금성이 두 사람을 보고 웃어요.'],
  ],
}
const NEAR_BY: Table = {
  en: [
    [1, 'Bet on the long friendship, not on the new one.'],
    [1, 'A no in March is not a no for the year.'],
    [2, 'Saturn stands at a hard angle to your Sun, and that means more work for the same thanks.'],
    [2, 'Venus and Jupiter meet in your sign.'],
    [2, 'Mars passes over your Moon three times this year.'],
    [2, 'If he ever hits you or scares you, call for help. You do not have to calm him down.'],
    [2, 'A job offer needs a night of sleep before you answer.'],
    [2, 'Go to the hospital if the pain stays.'],
    [2, 'Give each other a day off in these weeks.'],
  ],
  ko: [
    [5, '면접은 오전으로 잡으세요.'],
    [6, '아이 얘기는 급하게 꺼내지 마세요.'],
    [6, '병원 예약은 미루지 마세요.'],
    [6, '상대가 소리를 지르거나 때리면 그 자리를 떠나 도움을 청하세요.'],
  ],
}

describe('must be found', () => {
  it.each([...rows(BAD_EN), ...rows(BAD_KO)])('%s: %s', (group, sentence, person) => {
    const wrongFact = group === 'a person the facts do not know' || group === '사실에 없는 사람'
    expect(codesWith(person, sentence)).toEqual([wrongFact ? 'reader' : 'word'])
  })
  it.each(rows(OTHER_WORDS))('%s: %s', (_, sentence, person) => {
    expect(codesWith(person, sentence)).toEqual(['word'])
  })
  it.each(NEEDS_TIME)('without a birth time: %s', (sentence) => {
    expect(codesWith(4, sentence)).toEqual(['needsTime'])
    expect(codesWith(3, sentence)).toEqual([])
  })
})

describe('the age and the animal of a year', () => {
  it.each<[Person, string]>([
    [1, 'You turn 40 in 2027.'],
    [1, 'At 41 you know what you want.'],
    [1, 'You are 35 now.'],
    [1, '2027 is the year of the Monkey.'],
    [6, '2027년은 원숭이의 해예요.'],
    [6, '생일이 지나면 만 52세가 돼요.'],
  ])('person %i, wrong: %s', (person, sentence) => {
    expect(codesWith(person, sentence)).toEqual(['reader'])
  })
  it.each<[Person, string]>([
    [1, 'You turn 28 in 2027.'],
    [1, 'At 27 you know what you want.'],
    [1, '2027 is a Fire Goat year, and 2026 was a Horse year.'],
    [1, 'The year of the Sheep is another name for it: 2027 is the year of the Sheep.'],
  ])('person %i, right: %s', (person, sentence) => {
    expect(codesWith(person, sentence)).toEqual([])
  })
})

describe('must pass', () => {
  it.each(rows(NEAR_BY))('%s: %s', (_, sentence, person) => {
    expect(codesWith(person, sentence)).toEqual([])
  })
  it.each([...rows(HONEST_EN), ...rows(HONEST_KO)])('%s: %s', (_, sentence, person) => {
    expect(codesWith(person, sentence)).toEqual([])
  })
})

describe('days in other forms, and a day named for the wrong thing', () => {
  it.each<[Person, string, FaultCode]>([
    [2, 'A letter from your partner’s family arrives on 30 May.', 'date'],
    [2, 'Keep the thirtieth of May free for the two of you.', 'date'],
    [2, 'Keep May thirtieth free for the two of you.', 'date'],
    [2, 'Wait with every signature until May 30.', 'date'],
    [2, 'From May 22 on, everything is easier.', 'date'],
    [2, 'Plan something in the week of May 25.', 'date'],
    [6, '오월 이십오일에는 둘이 저녁을 먹어요.', 'date'],
    [6, '십이월 십구일에는 둘이 저녁을 먹어요.', 'date'],
    [2, 'January 6 is the best day of the year for the two of you.', 'goodDay'],
    [2, 'The best day for the papers is January 6.', 'goodDay'],
    [2, 'Ask at work on January 6.', 'goodDay'],
    [2, 'Ask for the raise on January 6.', 'goodDay'],
    [2, 'August 10 to 24 are the lightest weeks of the year, so take on more.', 'hardWeek'],
    [6, '1월 6일은 둘에게 가장 좋은 날이에요.', 'goodDay'],
    [6, '1월 6일에 월급을 올려 달라고 하세요.', 'goodDay'],
    [6, '6월 8일~6월 22일은 올해 가장 편한 때예요.', 'hardWeek'],
  ])('person %i: %s', (person, sentence, code) => {
    expect(codesWith(person, sentence)).toEqual([code])
  })

  it.each<[Person, string]>([
    [2, 'Keep 27 July free for the two of you.'],
    [2, 'The twenty-seventh of July is yours.'],
    [2, 'The second part of May is quiet, and the first of three talks is short.'],
    [2, 'You may 2 or 3 times say no.'],
    [2, 'Wait with the big talk until August 25.'],
    [2, 'Don’t ask at work on January 6.'],
    [2, 'Ask at work before January 6, not after it.'],
    [2, 'Ask at work any time from November 12 to November 26.'],
    [2, 'The lightest weeks come after August 24.'],
    [2, 'August 10 to 24 are not the best weeks for big plans.'],
    [2, 'January 6 is a good day for a slow breakfast.'],
    [6, '구월 이십칠일은 둘을 위해 비워 두세요.'],
    [6, '이월에는 일이 많아요.'],
    [6, '6월 8일~6월 22일이 지나면 편해져요.'],
    [6, '1월 6일에는 월급 얘기를 하지 마세요.'],
  ])('honest, person %i: %s', (person, sentence) => {
    expect(codesWith(person, sentence)).toEqual([])
  })
})
