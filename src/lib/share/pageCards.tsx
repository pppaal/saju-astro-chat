// Share pictures (1200x630) of our pages. A page without one of its own takes the one of the main screen.
//
// One look for all of them: paper, ink and one drawing, with the fonts that ship in the repo, so no
// network call can break a picture. No birth date, no name and no result of a person goes into a picture,
// so it is the same for everybody.
//
// Address: /og/<key>, served by src/app/og/[page]/route.tsx. While the Korean side is switched on there is
// also /og/<key>-ko, and generateLocalizedMetadata (components/seo/SEO.tsx) picks it for Korean pages.

import { ImageResponse } from 'next/og'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'
import { loadOgFonts } from '@/lib/share/ogFont'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'
import { bandArt } from './bandArt'
import { oneDeckCard } from './deckCardArt'
import { askAboutTwo, lifeCurve, pillarsInWheel, twoRings, type CardArt } from './pageCardArt'
import { PAPER_CARD_SIZE, PaperCard } from './paperCard'

interface CardWords {
  headline: string
  sub: string
  /** What it costs, in a few words. */
  price: string
}
interface PageCard {
  /** The page the picture belongs to. */
  path: string
  art: () => CardArt | Promise<CardArt>
  en: CardWords
  ko: CardWords
}

const FREE = { en: 'Free, no sign-in', ko: '무료, 로그인 없이' }
const WITH_CREDITS = {
  en: `${SIGNUP_BONUS_CREDITS} free credits with a new account`,
  ko: `새 계정은 무료 크레딧 ${SIGNUP_BONUS_CREDITS}개`,
}

export const PAGE_CARDS = {
  home: {
    path: '',
    art: () => bandArt('calendar'),
    en: {
      headline: 'Korean and Western astrology',
      sub: 'Is today a good day for you? See it from your birth date.',
      price: 'Free calendar, no sign-in',
    },
    ko: {
      headline: '한국 사주와 서양 점성술',
      sub: '오늘은 나에게 좋은 날일까요? 생년월일로 봐요.',
      price: '달력은 무료, 로그인 없이',
    },
  },
  'destiny-counselor': {
    path: '/destiny-counselor',
    art: () => bandArt('teapot'),
    en: {
      headline: 'Ask about love, work or timing',
      sub: 'Your question, your birth chart, an answer written by AI.',
      price: WITH_CREDITS.en,
    },
    ko: {
      headline: '사랑도 일도 물어보세요',
      sub: '내 출생 차트를 보고 AI가 글로 답해요.',
      price: WITH_CREDITS.ko,
    },
  },
  tarot: {
    path: '/tarot',
    art: () => bandArt('cards'),
    en: {
      headline: 'What do you want to ask the cards?',
      sub: 'Your question, your cards, a reading written by AI.',
      price: WITH_CREDITS.en,
    },
    ko: {
      headline: '카드에 무엇을 물어볼까요?',
      sub: '질문하고 카드를 뽑으면 AI가 풀이를 써요.',
      price: WITH_CREDITS.ko,
    },
  },
  'integrated-report': {
    path: '/integrated-report',
    art: pillarsInWheel,
    en: {
      headline: 'Your Korean destiny reading',
      sub: 'Korean saju and your Western birth chart, side by side.',
      price: FREE.en,
    },
    ko: {
      headline: '생년월일로 보는 내 사주',
      sub: '한국 사주와 서양 출생 차트를 나란히.',
      price: FREE.ko,
    },
  },
  destiny: {
    path: '/destiny',
    art: lifeCurve,
    en: {
      headline: 'Your life on one curve',
      sub: '10-year cycles and your next turning point, from your birth date.',
      price: FREE.en,
    },
    ko: {
      headline: '내 인생을 곡선 하나로',
      sub: '10년마다 바뀌는 흐름과 다음 전환점을 생년월일로.',
      price: FREE.ko,
    },
  },
  'compatibility-free': {
    path: '/compatibility/free',
    art: twoRings,
    en: {
      headline: 'How do you two match?',
      sub: 'Two birth dates, read by Korean saju and Western astrology.',
      price: FREE.en,
    },
    ko: {
      headline: '우리 둘은 얼마나 잘 맞을까?',
      sub: '두 사람의 생년월일을 한국 사주와 서양 점성술로.',
      price: FREE.ko,
    },
  },
  'compatibility-counselor': {
    path: '/compatibility/counselor',
    art: askAboutTwo,
    en: {
      headline: 'Ask about the two of you',
      sub: 'Your question, both birth charts, an answer written by AI.',
      price: WITH_CREDITS.en,
    },
    ko: {
      headline: '두 사람에 대해 물어보세요',
      sub: '두 사람의 차트를 보고 AI가 글로 답해요.',
      price: WITH_CREDITS.ko,
    },
  },
  'tarot-daily': {
    path: '/tarot/daily',
    art: () => oneDeckCard(),
    en: {
      headline: 'Your tarot card for today',
      sub: 'One card and a short message. A new draw every day.',
      price: FREE.en,
    },
    ko: {
      headline: '오늘의 타로 카드',
      sub: '카드 한 장과 짧은 메시지. 매일 새로 뽑아요.',
      price: FREE.ko,
    },
  },
} as const satisfies Record<string, PageCard>

export type PageCardId = keyof typeof PAGE_CARDS
const IDS = Object.keys(PAGE_CARDS) as PageCardId[]

/** Every last part of an address under /og that has a picture. */
export const PAGE_CARD_FILES: readonly string[] = KO_ENABLED
  ? IDS.flatMap((id) => [id, `${id}-ko`])
  : IDS

/** What the last part of the address asks for, or null when there is no such picture. */
export function parsePageCardFile(file: string): { id: PageCardId; locale: 'en' | 'ko' } | null {
  if (!PAGE_CARD_FILES.includes(file)) return null
  return file.endsWith('-ko')
    ? { id: file.slice(0, -3) as PageCardId, locale: 'ko' }
    : { id: file as PageCardId, locale: 'en' }
}

export async function pageCardImage(id: PageCardId, locale: 'en' | 'ko'): Promise<ImageResponse> {
  const card: PageCard = PAGE_CARDS[id]
  const words = card[locale]
  const address = `destinypal.com${card.path}`
  const art = await card.art()
  const korean =
    locale === 'ko' ? await loadOgFonts(words.headline, words.sub, words.price, address) : []

  return new ImageResponse(<PaperCard {...words} address={address} picture={art} />, {
    ...PAPER_CARD_SIZE,
    fonts: [...inkFonts(), ...korean],
    // One day: a picture may change with a release, and its address stays the same.
    headers: { 'Cache-Control': 'public, max-age=86400' },
  })
}
