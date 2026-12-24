/**
 * 하루하루의 표와 행성만의 줄을 언제 싣나(turnNeeds · counselorNeedsDays) — 하루를 묻는 말에는 반드시 싣고,
 * 삶을 묻는 보통 질문에는 싣지 않는다. 놓치는 쪽이 더 나쁘므로 묻는 말의 목록이 더 길다.
 */
import { describe, expect, it } from 'vitest'
import { asksAboutPlanets, asksOfLoveDay, needsSingleDays } from '@/lib/destiny/turnNeeds'
import { counselorNeedsDays } from '@/lib/destiny/counselorContextCache'

const DAYS = [
  'Is today a good day to have the talk with my sister?',
  'I have an interview tomorrow at ten. How will it go?',
  'Should I text him tonight or wait?',
  'Is this week a good time to ask for a raise?',
  'How does next week look for me?',
  'What should I watch out for over the next two weeks?',
  'What about the weekend?',
  'I see my lawyer on Thursday. Anything I should know?',
  'Which day is best to sign the lease, Dec 29 or January 4th?',
  'Would the 15th work better?',
  "I'm flying home on 1/14, is that a bad day?",
  'Can you pick a wedding date for us?',
  'What are my best dates in January?',
  'When should I tell my boss I am leaving?',
  "When's a good time to call my dad?",
  'Give me the next ten days, day by day.',
  'He wants to propose on New Year’s Eve. Good idea?',
  'How soon should I apply?',
  'Is the week of Dec 21 a good time to give notice?',
  '오늘 고백해도 될까요?',
  '내일 면접인데 어떨까요?',
  '이번 주에 계약해도 괜찮아요?',
  '다음 주는 어때요?',
  '담주에 엄마한테 말해도 될까요?',
  '이번 주말에 만나기로 했는데 어떻게 할까요?',
  '금요일에 만나면 어떨까요?',
  '이사하기 좋은 날 잡아 주세요',
  '1월에 좋은 날은 언제예요?',
  '며칠이 제일 좋아요?',
  '1월 14일에 수술인데 괜찮을까요?',
  '23일은요?',
  '택일 좀 해 주세요',
  '언제 말하는 게 좋을까요?',
  '언제쯤 연락하면 좋을까요?',
  '월말에 돈이 들어올까요?',
  '설 연휴에 가족들한테 말해도 될까요?',
  '당장 사표를 내도 될까요?',
]
const NO_DAYS = [
  'Read my birth chart',
  'Should I take the job or keep my business?',
  'Which months in 2027 look best for a big decision?',
  'Can you walk me through all of 2027, month by month?',
  'When would be a good time to put the house on the market?',
  'What are we most likely to fight about, and how do we get past it?',
  'I work sixty hours a week and I am tired. Is this job right for me?',
  'We fight every day. Are we a good match?',
  'Will I ever get married?',
  'I quit my day job last year. Was that a mistake?',
  'My mother needs help every week. Should she move in with us?',
  '제 사주 전체적으로 자세히 풀어 주세요',
  '재수해도 될까요?',
  '저한테 맞는 전공은 뭐예요?',
  '동생이랑은 사이가 언제쯤 풀릴까요?',
  '저는 어떤 사람이랑 잘 맞아요?',
  '그럼 돈은 언제부터 풀려?',
  '주말부부로 지내도 괜찮을까요?',
  '2027년에 이직해도 될까요?',
  '옛날에는 안 그랬는데 요즘 자꾸 싸워요',
]
const PLANETS = [
  'Is Mercury retrograde going to mess with my move?',
  'What does my Venus say about love?',
  'Do the eclipses matter for me next year?',
  'What is my rising sign?',
  'Read my birth chart',
  '토성 회귀가 뭐예요?',
  '제 별자리로는 어때요?',
  '이번 일식이 저한테 영향이 있나요?',
]
const NO_PLANETS = [
  'Should I take the job or keep my business?',
  'How do I bring up hard things with him?',
  '화가 날 때 어떻게 말해요?',
  '다음 달은 어때요?',
  '이번 달은 어때요?',
  '요양원에 모셔도 될까요?',
]

describe('needsSingleDays', () => {
  it.each(DAYS)('sends the day tables: %s', (q) => expect(needsSingleDays([q])).toBe(true))
  it.each(NO_DAYS)('leaves them out: %s', (q) => expect(needsSingleDays([q])).toBe(false))

  it('looks at the question before this one, not further back', () => {
    const open = 'Which day next week is best for the talk?'
    expect(needsSingleDays(['And what do I say if she gets angry?', open])).toBe(true)
    expect(needsSingleDays(['What about money?', 'And what do I say?', open])).toBe(false)
  })

  it('reads the question, not the answer before it', () => {
    const before = { text: 'Should I change jobs?', answer: 'Send the message on January 5.' }
    expect(needsSingleDays(['What kind of work suits me?', before])).toBe(false)
  })
})

describe('asksAboutPlanets', () => {
  it.each(PLANETS)('sends the planet lines: %s', (q) => expect(asksAboutPlanets([q])).toBe(true))
  it.each(NO_PLANETS)('leaves them out: %s', (q) => expect(asksAboutPlanets([q])).toBe(false))
})

describe('counselorNeedsDays', () => {
  const body = {
    birthDate: '1988-03-04',
    birthTime: '10:20',
    gender: 'female',
    latitude: 41.88,
    longitude: -87.63,
    timezone: 'America/Chicago',
    userTimezone: 'America/Chicago',
  }
  const now = new Date('2026-12-26T18:00:00Z')

  it('adds the month whose last days sit inside the fourteen (MONTH DAYS leaves that month out)', () => {
    expect(needsSingleDays(['How is December for me?'])).toBe(false)
    expect(counselorNeedsDays(body, ['How is December for me?'], now)).toBe(true)
    expect(counselorNeedsDays(body, ['12월은 어때요?'], now)).toBe(true)
    // 남은 날이 14일 밖까지 가는 달은 ## MONTH DAYS 가 따로 싣는다.
    expect(counselorNeedsDays(body, ['How is March for me?'], now)).toBe(false)
  })

  it('does not fail without a birth date', () => {
    expect(counselorNeedsDays({}, ['How is December for me?'], now)).toBe(false)
  })
})

describe('a day the two spend as a couple', () => {
  it.each([
    'Which Saturday in May is best for the wedding?',
    'he wants to propose in april',
    'i was gonna surprise her with a weekend away in april, just us',
    '3월에 상견례해도 돼요?',
    '언제 고백해요?',
  ])('%s', (q) => expect(asksOfLoveDay([q])).toBe(true))
  it.each([
    'her mom wants to stay till march. now what',
    'When do I tell him about the loan?',
    'Is March a good time to move the shop?',
    '3월에 엄마한테 말해도 될까요?',
  ])('%s: no', (q) => expect(asksOfLoveDay([q])).toBe(false))
})
