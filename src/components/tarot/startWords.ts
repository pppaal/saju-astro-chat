import type { SiteLocale } from '@/components/site/links'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'

interface StartWords {
  title: string
  lead: string
  box: { label: string; example: string; send: string; sending: string }
  /** For somebody without an account: when it is asked for and what is free. */
  guest: string
  /** A row that opens a window: what is chosen now stands in it. */
  count: { row: string; title: string }
  backs: { row: string; title: string }
  credits: (n: number) => string
  done: string
  examples: string
  today: { title: string; text: string; link: string }
}

export const START_WORDS: Record<SiteLocale, StartWords> = {
  en: {
    title: 'What do you want to ask the cards?',
    lead: 'Write your question, pick your cards yourself, and an AI reads them for you.',
    box: {
      label: 'Your question',
      example: "What's on your mind?",
      send: 'Start reading',
      sending: 'One moment…',
    },
    guest: `You pick your cards first and sign in for free to see the reading. New accounts get ${SIGNUP_BONUS_CREDITS} credits.`,
    count: { row: 'How many cards', title: 'How many cards?' },
    backs: { row: 'Card backs', title: 'Choose your card backs' },
    credits: (n) => (n === 1 ? '1 credit' : `${n} credits`),
    done: 'Done',
    examples: 'Or tap one of these',
    today: {
      title: 'Only want one card today?',
      text: 'Everybody gets one free card a day, without signing in.',
      link: 'See today’s card',
    },
  },
  ko: {
    title: '카드에 무엇을 물어볼까요?',
    lead: '질문을 적고 카드를 직접 고르면, AI가 카드를 읽어 드려요.',
    box: {
      label: '질문',
      example: '어떤 고민이 있으신가요?',
      send: '리딩 시작',
      sending: '잠시만요…',
    },
    guest: `카드를 먼저 고르고, 리딩을 볼 때 무료로 로그인해요. 새로 가입하면 ${SIGNUP_BONUS_CREDITS}크레딧을 드려요.`,
    count: { row: '카드 장수', title: '카드를 몇 장 볼까요?' },
    backs: { row: '카드 뒷면', title: '카드 뒷면 고르기' },
    credits: (n) => `${n}크레딧`,
    done: '완료',
    examples: '이런 질문으로 바로 시작해도 좋아요',
    today: {
      title: '오늘은 한 장만 볼까요?',
      text: '하루에 한 장은 로그인 없이 누구나 무료예요.',
      link: '오늘의 카드 보기',
    },
  },
}

/** Questions to start with at once, for somebody who sits before an empty box. */
export const EXAMPLE_QUESTIONS: ReadonlyArray<Record<SiteLocale, string>> = [
  { ko: '헤어진 그 사람, 다시 연락 올까요?', en: 'Will my ex reach out again?' },
  { ko: '지금 이 사람과 잘 될 수 있을까요?', en: 'Will it work out with this person?' },
  { ko: '썸 타는 그 사람 속마음이 궁금해요', en: 'What are they really feeling about me?' },
  { ko: '이직, 지금이 타이밍일까요?', en: 'Is now the time to change jobs?' },
  { ko: '이번 달 금전운은 어떤가요?', en: "How's my money luck this month?" },
  { ko: '고민 중인 이 선택, 어디로 가야 할까요?', en: 'Which way on this choice?' },
  { ko: '올해 나에게 올 가장 큰 변화는?', en: 'My biggest change this year?' },
  { ko: '지금 내 연애운 흐름은?', en: "Where's my love life headed?" },
]
