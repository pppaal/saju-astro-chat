import type { SiteLocale } from '@/components/site/links'
import { freeThings, paidThings } from '@/components/site/offers'
import type { Point } from '@/components/site/Points'
import type { PriceListItem } from '@/components/site/PriceList'
import type { Question } from '@/components/site/Questions'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import { CREDIT_PACKS, formatPrice } from '@/lib/config/pricing'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'

/** Every line is checked against the code. The numbers are the constants the code charges with. */
export interface AboutWords {
  title: string
  lead: string
  start: string
  startNote: string
  how: { title: string; steps: Point[] }
  /** Shown only once lib/config/founder.ts has a name. */
  founderTitle: string
  costs: {
    title: string
    lead: string
    prices: PriceListItem[]
    credits: string
    allPrices: string
  }
  before: { title: string; lead: string; questions: Record<AboutQuestion, Question>; more: string }
}

/** In the order the page shows them. */
export type AboutQuestion = 'future' | 'notFor' | 'privacy' | 'languages' | 'who'

const { mini } = CREDIT_PACKS

/** `yearOpen`: /2027 is on sale. When it is not, that page is a 404 and nothing here may name it. */
export function aboutWords(locale: SiteLocale, yearOpen: boolean): AboutWords {
  return (locale === 'ko' ? ko : en)(yearOpen)
}

const en = (yearOpen: boolean): AboutWords => ({
  title: 'What is DestinyPal?',
  lead: 'DestinyPal (also written Destiny Pal) reads your birth date in two old ways: Korean saju and Western astrology. You see your good days, your take-it-easy days, and the reason for each.',
  start: 'See your free calendar',
  startNote: 'No sign-in needed.',
  how: {
    title: 'How does it work?',
    steps: [
      {
        art: 'wheel',
        title: 'Two old ways to read a birthday',
        text: 'Saju turns the moment you were born into eight characters. Astrology looks at where the Sun, the Moon and the planets stood.',
      },
      {
        art: 'scales',
        title: 'Code works out the days',
        text: 'Our code draws both charts and checks every day against them by fixed rules. No AI picks your days.',
      },
      {
        art: 'book',
        title: 'AI only finds the words',
        text: 'Ask a question, and an AI puts our dates and reasons into plain words. In tarot, it reads the cards you draw. It can make mistakes.',
      },
    ],
  },
  founderTitle: 'Who founded DestinyPal?',
  costs: {
    title: 'What’s free, and what isn’t?',
    lead: 'Everything free works without an account.',
    prices: [
      ...freeThings('en', { yearOpen }).map((thing) => ({ ...thing, price: 'Free' })),
      ...paidThings('en', { yearOpen }),
    ],
    credits: `You get ${SIGNUP_BONUS_CREDITS} free credits when you join, good for ${SIGNUP_BONUS_VALID_DAYS} days. After that, ${mini.credits} credits cost ${formatPrice(mini.pricing.usd, 'USD', 'en')}. You pay once; there’s no subscription.`,
    allPrices: 'See all prices',
  },
  before: {
    title: 'Before you start',
    lead: 'It can’t tell you the future, and it can’t replace a doctor, a lawyer or a therapist.',
    questions: {
      future: {
        title: 'Does DestinyPal predict the future?',
        answer: [
          'No. It shows which way a day leans in two old traditions. What you do with the day is up to you.',
        ],
      },
      notFor: {
        title: 'Who is it not for?',
        answer: [
          'Anyone who wants certainty, and anyone under 14, or under 16 in the EU. For health, legal or money questions, please ask a professional.',
          'If you’re in a crisis, call or text 988 in the US, or call 109 in Korea. It’s free, day and night.',
        ],
      },
      privacy: {
        title: 'Is my birth data kept private?',
        answer: [
          'Yes. We don’t sell it, and it isn’t used to train AI. Without an account, we keep it without your name, for six months at most.',
          'When you ask a question, it goes to the AI service that writes the answer, together with your chart. You can delete your account at any time. [Read the privacy policy](/policy/privacy)',
        ],
      },
      languages: {
        title: 'What languages does DestinyPal support?',
        answer: [
          `The site is in ${KO_ENABLED ? 'English and Korean' : 'English'}. Ask a counselor in another language, and the answer comes back in that language.`,
        ],
      },
      who: {
        title: 'Who runs DestinyPal?',
        answer: [
          'One person in South Korea. If something is wrong or unclear, [write to us](/contact). You’ll hear back within two business days.',
        ],
      },
    },
    more: 'More questions and answers',
  },
})

const ko = (yearOpen: boolean): AboutWords => ({
  title: 'DestinyPal은 어떤 곳인가요?',
  lead: 'DestinyPal(Destiny Pal로도 써요)은 생년월일을 두 가지 오래된 방식, 한국의 사주와 서양의 점성술로 읽어요. 좋은 날과 쉬어 갈 날을, 그 이유와 함께 볼 수 있어요.',
  start: '무료 달력 보기',
  startNote: '로그인은 필요 없어요.',
  how: {
    title: '어떻게 작동하나요?',
    steps: [
      {
        art: 'wheel',
        title: '생일을 읽는 두 가지 오래된 방식',
        text: '사주는 태어난 순간을 여덟 글자로 바꿔요. 점성술은 그때 해와 달, 행성이 어디에 있었는지를 봐요.',
      },
      {
        art: 'scales',
        title: '날은 코드가 계산해요',
        text: '코드가 두 차트를 그리고, 하루하루를 정해진 규칙으로 맞춰 봐요. AI가 날을 고르지 않아요.',
      },
      {
        art: 'book',
        title: 'AI는 말로 옮기기만 해요',
        text: '질문을 하면 AI가 코드에서 나온 날짜와 이유를 쉬운 말로 옮겨요. 타로에서는 직접 뽑은 카드를 읽어요. 틀릴 때도 있어요.',
      },
    ],
  },
  founderTitle: 'DestinyPal은 누가 만들었나요?',
  costs: {
    title: '무엇이 무료인가요?',
    lead: '무료인 것은 모두 계정 없이 쓸 수 있어요.',
    prices: [
      ...freeThings('ko', { yearOpen }).map((thing) => ({ ...thing, price: '무료' })),
      ...paidThings('ko', { yearOpen }),
    ],
    credits: `가입하면 ${SIGNUP_BONUS_CREDITS}크레딧을 무료로 드리고, ${SIGNUP_BONUS_VALID_DAYS}일 동안 쓸 수 있어요. 그다음은 ${mini.credits}크레딧에 ${formatPrice(mini.pricing.krw, 'KRW', 'ko')}이에요. 한 번만 결제하고, 구독은 없어요.`,
    allPrices: '가격 모두 보기',
  },
  before: {
    title: '시작하기 전에',
    lead: '미래를 알려 주지는 못하고, 의사나 변호사, 심리 치료사를 대신할 수도 없어요.',
    questions: {
      future: {
        title: 'DestinyPal이 미래를 예언하나요?',
        answer: [
          '아니요. 두 가지 오래된 전통에서 하루가 어느 쪽으로 기우는지를 보여 드려요. 그날을 어떻게 쓸지는 내가 정해요.',
        ],
      },
      notFor: {
        title: '어떤 분께는 맞지 않나요?',
        answer: [
          '확실한 답을 원하는 분, 그리고 만 14세 미만(EU는 만 16세 미만)인 분이에요. 건강, 법률, 돈 문제는 전문가에게 물어봐 주세요.',
          '위기 상황이라면 한국은 109로 전화하고, 미국은 988로 전화하거나 문자해 주세요. 밤낮없이 무료예요.',
        ],
      },
      privacy: {
        title: '내 출생 정보는 안전하게 지켜지나요?',
        answer: [
          '네. 팔지 않고, AI 학습에도 쓰이지 않아요. 계정이 없으면 이름 없이, 길어야 6개월 동안 보관해요.',
          '질문을 하면 그 질문이 차트와 함께 답을 쓰는 AI 서비스로 전달돼요. 계정은 언제든 직접 삭제할 수 있어요. [개인정보처리방침 읽기](/policy/privacy)',
        ],
      },
      languages: {
        title: 'DestinyPal은 어떤 언어를 지원하나요?',
        answer: [
          `사이트는 ${KO_ENABLED ? '영어와 한국어로' : '영어로'} 되어 있어요. 상담사에게 다른 언어로 질문하면 그 언어로 답해 드려요.`,
        ],
      },
      who: {
        title: 'DestinyPal은 누가 운영하나요?',
        answer: [
          '한국에 사는 한 사람이 운영해요. 틀리거나 알기 어려운 점이 있으면 [문의해 주세요](/contact). 영업일 기준 2일 안에 답해 드려요.',
        ],
      },
    },
    more: '질문과 답 더 보기',
  },
})
