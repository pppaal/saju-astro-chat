// Where a page that answers a general question can lead: one honest next step for each topic.
// Every line is checked against the code, and the numbers are the constants the code charges with.
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'
import { YEAR_REPORT_PRICE_CREDITS, YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import type { SiteLocale } from './links'

/** calendar: your days this month. year: the year ahead, yearReport: the same with the new report. match: two people. ask: a counselor. cards: tarot. */
export type NextStepTopic = 'calendar' | 'year' | 'yearReport' | 'match' | 'ask' | 'cards'

interface NextStepWords {
  title: string
  text: string
  button: string
  /** What it costs and whether an account is needed. */
  note: string
}

const year = YEAR_REPORT_TARGET_YEAR
const credits = SIGNUP_BONUS_CREDITS
const questions = Math.floor(SIGNUP_BONUS_CREDITS / CREDIT_COSTS.counselorTurn)
const { small, large } = CREDIT_COSTS.tarotReading

export const NEXT_STEPS: Record<
  NextStepTopic,
  { href: string } & Record<SiteLocale, NextStepWords>
> = {
  calendar: {
    href: '/calendar',
    en: {
      title: 'What about your own days?',
      text: 'Your birth details turn this month into a calendar: your good days, the days to take it easy, and the reason for each.',
      button: 'See your free calendar',
      note: 'No sign-in needed.',
    },
    ko: {
      title: '내 하루하루는 어떨까요?',
      text: '출생 정보를 넣으면 이번 달 좋은 날과 쉬어 갈 날을, 그 이유와 함께 달력으로 보여 드려요.',
      button: '무료 달력 보기',
      note: '로그인은 필요 없어요.',
    },
  },
  year: {
    href: '/2027',
    en: {
      title: `What about your ${year}?`,
      text: 'See when the Korean new year starts where you are, and read your first key weeks in full.',
      button: 'See your free preview',
      note: `No sign-in needed. The whole ${year} calendar costs ${YEAR_REPORT_PRICE_CREDITS} credits.`,
    },
    ko: {
      title: `나의 ${year}년은 어떨까요?`,
      text: '사주의 새해가 내가 있는 곳에서 언제 시작하는지, 첫 중요한 몇 주가 어떤지 볼 수 있어요.',
      button: '무료 미리보기 보기',
      note: `로그인은 필요 없어요. ${year}년 달력 전체는 ${YEAR_REPORT_PRICE_CREDITS}크레딧이에요.`,
    },
  },
  yearReport: {
    href: '/2027',
    en: {
      title: `What about your ${year}?`,
      text: 'Your birthday gives you a month to look out for, and the reason. The face too, if you know your birth time.',
      button: 'See yours, free',
      note: `No sign-in needed. The whole ${year} report costs ${YEAR_REPORT_PRICE_CREDITS} credits.`,
    },
    ko: {
      title: `나의 ${year}년은 어떨까요?`,
      text: '생일만 넣으면 눈여겨볼 달과 그 이유를 알려 드려요. 태어난 시간을 알면 얼굴도 볼 수 있어요.',
      button: '내 것 무료로 보기',
      note: `로그인은 필요 없어요. ${year}년 리포트 전체는 ${YEAR_REPORT_PRICE_CREDITS}크레딧이에요.`,
    },
  },
  match: {
    href: '/compatibility/free',
    en: {
      title: 'What about the two of you?',
      text: 'A sign is one small part of a birth chart. Put in two birth dates and see how the whole charts fit together.',
      button: 'Compare two birth dates',
      note: 'Free, and no sign-in needed.',
    },
    ko: {
      title: '우리 둘은 어떨까요?',
      text: '띠나 별자리는 출생 차트의 작은 한 부분이에요. 두 사람의 생년월일을 넣으면 차트 전체가 어떻게 맞는지 볼 수 있어요.',
      button: '두 생일 맞춰 보기',
      note: '무료이고, 로그인은 필요 없어요.',
    },
  },
  ask: {
    href: '/destiny-counselor',
    en: {
      title: 'Have a question of your own?',
      text: 'Ask in your own words. Our code reads your saju and your birth chart, and an AI puts the answer into plain words.',
      button: 'Ask a question',
      note: `You sign in for free to get the answer. New accounts get ${questions} questions.`,
    },
    ko: {
      title: '따로 궁금한 게 있나요?',
      text: '궁금한 걸 그대로 적어 보세요. 코드가 사주와 출생 차트를 읽고, AI가 쉬운 말로 풀어 드려요.',
      button: '질문하기',
      note: `답을 받을 때 무료로 로그인해요. 새로 가입하면 질문 ${questions}개를 드려요.`,
    },
  },
  cards: {
    href: '/tarot',
    en: {
      title: 'What about your own question?',
      text: 'Type it in, pick your cards, and an AI reads them for you.',
      button: 'Ask the cards',
      note: `You sign in for free to see the reading. New accounts get ${credits} credits, and a reading costs ${small} or ${large}.`,
    },
    ko: {
      title: '내 질문에는 어떨까요?',
      text: '질문을 적고 카드를 고르면, AI가 카드를 읽어 드려요.',
      button: '카드에 물어보기',
      note: `리딩을 볼 때 무료로 로그인해요. 새로 가입하면 ${credits}크레딧을 드리고, 리딩은 ${small}~${large}크레딧이에요.`,
    },
  },
}
