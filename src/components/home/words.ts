// Every word of the main screen, English and Korean side by side. The numbers come from the constants the
// code charges with, so the page can never name another price or another count.
import type { SiteLocale } from '@/components/site/links'
import { BANDS } from '@/components/site/offers'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { CREDIT_PACKS, formatPrice } from '@/lib/config/pricing'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'

const { counselorTurn, tarotReading } = CREDIT_COSTS
const pack = CREDIT_PACKS.mini
const freeQuestions = Math.floor(SIGNUP_BONUS_CREDITS / counselorTurn)
const creditsEn = (n: number) => `${n} ${n === 1 ? 'credit' : 'credits'}`

export const HOME_WORDS = {
  en: {
    title: 'Korean and Western astrology',
    bands: 'What you can do here',
    calendar: {
      name: BANDS.calendar.en,
      tag: 'Free',
      line: 'Is today a good day for\u00a0you?',
      start: 'Add your birthday',
      see: 'See my calendar',
      waiting: 'Your day',
    },
    ask: {
      name: BANDS.ask.en,
      tag: `First ${freeQuestions} free`,
      tagSignedIn: `${creditsEn(counselorTurn)} each`,
      line: 'Ask about love or work',
    },
    tarot: { name: BANDS.tarot.en, tag: 'Free daily card', line: 'Pull a card for today' },
    year: { name: BANDS.year.en, tag: 'Free preview', line: 'You in the Year of the Goat' },
    pair: { name: BANDS.pair.en, tag: 'Free', line: 'Are you a good match?' },
    signIn: 'Ask AI needs a free sign-in. The others don’t.',
    onDevice: 'Your birthday is saved on this device.',
    inAccount: 'Birthday from your account.',
    change: 'Change',
    remove: 'Remove',
    removed: 'Your details are gone from this device.',
    signOut: 'Sign out',
    aboutSaju:
      'Korean astrology (saju) reads the year, month, day and hour you were born. No birth time? It still works.',
    moreTitle: 'More to look at',
    money: `Good days, your birth chart and a daily card are free. Ask AI costs ${creditsEn(counselorTurn)} a question, and ${creditsEn(pack.credits)} are ${formatPrice(pack.pricing.usd, 'USD', 'en')}. No subscription.`,
    prices: 'See all prices',
  },
  ko: {
    title: '한국 사주와 서양 점성술',
    bands: '여기서 할 수 있는 것',
    calendar: {
      name: BANDS.calendar.ko,
      tag: '무료',
      line: '오늘은 나에게 좋은 날일까요?',
      start: '내 생일 넣기',
      see: '내 달력 보기',
      waiting: '나의 오늘',
    },
    ask: {
      name: BANDS.ask.ko,
      tag: `처음 ${freeQuestions}번 무료`,
      tagSignedIn: `질문마다 ${counselorTurn} 크레딧`,
      line: '사랑도 일도 물어보세요',
    },
    tarot: { name: BANDS.tarot.ko, tag: '오늘의 카드 무료', line: '오늘의 카드 한 장 뽑기' },
    year: { name: BANDS.year.ko, tag: '무료 미리보기', line: '양의 해, 나는 어떨까요?' },
    pair: { name: BANDS.pair.ko, tag: '무료', line: '우리, 잘 맞을까요?' },
    signIn: 'AI 상담만 무료 로그인이 필요해요. 나머지는 그냥 볼 수 있어요.',
    onDevice: '생일이 이 기기에 저장돼 있어요.',
    inAccount: '계정에 저장된 생일이에요.',
    change: '바꾸기',
    remove: '지우기',
    removed: '이 기기에 있던 내 정보를 지웠어요.',
    signOut: '로그아웃',
    aboutSaju: '사주는 태어난 해, 달, 날, 시간을 읽어요. 시간을 몰라도 볼 수 있어요.',
    moreTitle: '더 둘러보기',
    money: `좋은 날, 출생 차트, 오늘의 카드는 무료예요. AI 상담은 질문마다 ${counselorTurn} 크레딧이고, ${pack.credits} 크레딧은 ${formatPrice(pack.pricing.krw, 'KRW', 'ko')}이에요. 구독은 없어요.`,
    prices: '가격 모두 보기',
  },
} as const satisfies Record<SiteLocale, unknown>

/** What a full tarot reading costs: "1 or 2 credits". */
export const TAROT_READING_PRICE: Record<SiteLocale, string> = {
  en: `${tarotReading.small} or ${creditsEn(tarotReading.large)}`,
  ko: `${tarotReading.small}~${tarotReading.large} 크레딧`,
}

export const COUNSELOR_PRICE: Record<SiteLocale, string> = {
  en: `${creditsEn(counselorTurn)} a question`,
  ko: `질문마다 ${counselorTurn} 크레딧`,
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DAYS_KO = '일월화수목금토'
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')

/** '2027-01-05' is "Tuesday, Jan 5" and "1월 5일 화요일". */
export function homeDate(iso: string, locale: SiteLocale): string {
  const [y, m, d] = iso.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return locale === 'ko'
    ? `${m}월 ${d}일 ${DAYS_KO[day]}요일`
    : `${DAYS[day]}, ${MONTHS[m - 1]} ${d}`
}
