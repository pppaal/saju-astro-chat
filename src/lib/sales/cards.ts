// The written cards after a free result. The sales AI picks one of them by its number and never writes a word.
// Every sentence is checked against the code, and every number is the constant the code charges with.
import { NEXT_STEPS } from '@/components/site/nextSteps'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS, signupQuestions } from '@/lib/config/signupBonus'
import { YEAR_REPORT_PRICE_CREDITS, YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import type { CardId, ValueId, WrittenCardId } from './types'

export interface CardWords {
  title: string
  text: string
  button: string
  /** Under the button, for somebody who is not signed in: what it costs, when an account is needed. */
  note: string
  /** The same for a member. New-account gifts are not offered to members. */
  memberNote: string
}

/**
 * Where the button goes. The page that shows the card knows the address:
 *   'ask'     the counselor, with the birth details of this page
 *   'couple'  the couple counselor, with both people
 *   'cards'   /tarot
 *   'year'    /2027. Only while the year report is on sale (isYearReportEnabled)
 */
export type CardGoal = 'ask' | 'couple' | 'cards' | 'year'

export interface WrittenCard {
  goal: CardGoal
  en: CardWords
  ko: CardWords
}

const credits = (n: number) => `${n} ${n === 1 ? 'credit' : 'credits'}`

const asks = (turn: number) => {
  const gift = signupQuestions(turn)
  return {
    en: {
      note: `You sign in for free to get the answer. New accounts get ${gift} ${gift === 1 ? 'question' : 'questions'}.`,
      memberNote: `Each question uses ${credits(turn)}.`,
    },
    ko: {
      note: `답을 받을 때 무료로 로그인해요. 새로 가입하면 질문 ${gift}개를 드려요.`,
      memberNote: `질문 하나에 ${turn}크레딧을 써요.`,
    },
  }
}
const askOne = asks(CREDIT_COSTS.counselorTurn)
const askTwo = asks(CREDIT_COSTS.compatibilityTurn)

const { small, large, largeSpreadMinCards } = CREDIT_COSTS.tarotReading
const three = 3 < largeSpreadMinCards ? small : large

const year = YEAR_REPORT_TARGET_YEAR
const toYear = (title: { en: string; ko: string }): WrittenCard => ({
  goal: 'year',
  en: {
    ...NEXT_STEPS.year.en,
    title: title.en,
    memberNote: `The whole ${year} calendar costs ${YEAR_REPORT_PRICE_CREDITS} credits.`,
  },
  ko: {
    ...NEXT_STEPS.year.ko,
    title: title.ko,
    memberNote: `${year}년 달력 전체는 ${YEAR_REPORT_PRICE_CREDITS}크레딧이에요.`,
  },
})

export const CARDS: Record<WrittenCardId, WrittenCard> = {
  calendar_year: toYear(
    // The usual title of this step.
    { en: NEXT_STEPS.year.en.title, ko: NEXT_STEPS.year.ko.title }
  ),
  calendar_ask: {
    goal: 'ask',
    en: {
      title: 'Is something on your mind this month?',
      text: 'Ask in your own words. The birth details of this calendar go along, so you don’t type them again.',
      button: 'Ask a question',
      ...askOne.en,
    },
    ko: {
      title: '이번 달에 궁금한 게 있나요?',
      text: '궁금한 걸 그대로 적어 보세요. 이 달력의 출생 정보가 함께 가서 다시 적지 않아도 돼요.',
      button: '질문하기',
      ...askOne.ko,
    },
  },
  couple_ask: {
    goal: 'couple',
    en: {
      title: 'Have a question about the two of you?',
      text: 'Ask in your own words. Both birthdays go along, so you can start right away.',
      button: 'Ask a question',
      ...askTwo.en,
    },
    ko: {
      title: '두 사람에 대해 궁금한 게 있나요?',
      text: '궁금한 걸 그대로 적어 보세요. 두 사람의 생일이 함께 가서 바로 물어볼 수 있어요.',
      button: '질문하기',
      ...askTwo.ko,
    },
  },
  couple_start: {
    goal: 'couple',
    en: {
      title: 'Not sure what to ask?',
      text: 'Start with one of these. What do we get wrong about each other? What do we do well together? Your own question works too.',
      button: 'Ask about the two of you',
      ...askTwo.en,
    },
    ko: {
      title: '무엇을 물어볼지 모르겠나요?',
      text: '이런 질문으로 시작해 보세요. 우리는 서로 무엇을 오해할까요? 둘이 함께하면 무엇이 잘될까요? 다른 질문도 괜찮아요.',
      button: '두 사람에 대해 묻기',
      ...askTwo.ko,
    },
  },
  couple_year: toYear({
    en: `That was the two of you. What about your own ${year}?`,
    ko: `두 사람은 봤어요. 나의 ${year}년은 어떨까요?`,
  }),
  daily_ask: {
    goal: 'cards',
    en: {
      ...NEXT_STEPS.cards.en,
      memberNote: `A reading costs ${small} or ${credits(large)}.`,
    },
    ko: {
      ...NEXT_STEPS.cards.ko,
      memberNote: `리딩은 ${small}~${large}크레딧이에요.`,
    },
  },
  daily_three: {
    goal: 'cards',
    en: {
      title: 'One card is a short answer',
      text: 'For a question of your own you can pick three. An AI reads all three for you.',
      button: 'Ask the cards',
      note: `Three cards cost ${credits(three)}. You sign in for free to see the reading, and new accounts get ${credits(SIGNUP_BONUS_CREDITS)}.`,
      memberNote: `Three cards cost ${credits(three)}.`,
    },
    ko: {
      title: '한 장은 짧은 대답이에요',
      text: '내 질문으로는 세 장을 뽑을 수 있어요. AI가 세 장을 모두 읽어 드려요.',
      button: '카드에 물어보기',
      note: `세 장은 ${three}크레딧이에요. 리딩을 볼 때 무료로 로그인하고, 새로 가입하면 ${SIGNUP_BONUS_CREDITS}크레딧을 드려요.`,
      memberNote: `세 장은 ${three}크레딧이에요.`,
    },
  },
  daily_year: toYear({
    en: `That was today. What about your ${year}?`,
    ko: `오늘은 봤어요. 나의 ${year}년은 어떨까요?`,
  }),
}

/** While the year report is not on sale, such a card would lead to a page that is not there. */
export const leadsToYear = (card: CardId): boolean =>
  card in CARDS && CARDS[card as WrittenCardId].goal === 'year'

/** What the admin page and the AI call a card, and every other value of the six places. */
export const CARD_NAME: Record<ValueId, string> = {
  calendar_today: '원래 카드 (2027 링크 한 줄)',
  calendar_year: '2027 미리보기 카드',
  calendar_ask: '상담 질문 카드',
  couple_today: '원래 카드 (더 깊이 알고 싶나요?)',
  couple_ask: '상담 질문 카드 (값을 적음)',
  couple_start: '질문 예를 보여 주는 카드',
  couple_year: '2027 미리보기 카드',
  daily_today: '원래 카드 (질문하기 버튼)',
  daily_ask: '내 질문 카드 (값을 적음)',
  daily_three: '세 장 뽑기 카드',
  daily_year: '2027 미리보기 카드',
  goal_own: '만화마다 자기 페이지',
  goal_year: '모두 2027 페이지',
  goal_calendar: '모두 캘린더',
  ex_none: '예시 그림 없음',
  ex_year: '2027 리포트 예시',
  ex_calendar: '캘린더 예시',
  ex_couple: '커플 리포트 예시',
  ex_card: '오늘의 카드 예시',
  year_none: '한 줄 없음',
  year_price: '값을 적은 한 줄',
  year_inside: '리포트 예시와 한 줄',
}
