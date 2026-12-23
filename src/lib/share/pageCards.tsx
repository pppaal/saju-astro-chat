/* eslint-disable @next/next/no-img-element -- the program that draws the picture knows only plain <img> */
// Share pictures (1200x630) for pages that only had the logo or the picture of the page above them.
//
// One look for all of them: paper, ink and one drawing, with the fonts that ship in the repo, so no
// network call can break a picture. No birth date, no name and no result of a person goes into a picture,
// so it is the same for everybody.
//
// Address: /og/<key>, served by src/app/og/[page]/route.tsx. While the Korean side is switched on there is
// also /og/<key>-ko, and generateLocalizedMetadata (components/seo/SEO.tsx) picks it for Korean pages.

import { ImageResponse } from 'next/og'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'
import { loadOgFonts } from '@/lib/share/ogFont'
import { paperMarksSvg, paperStyle } from '@/lib/social/cardDesign/ink/art/paper'
import { svgUri } from '@/lib/social/cardDesign/ink/art/svg'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'
import { FONT, INK, INK_2, INK_3, PAPER, SEAL } from '@/lib/social/cardDesign/ink/tokens'
import {
  askAboutTwo,
  lifeCurve,
  oneCard,
  pillarsInWheel,
  twoRings,
  type CardArt,
} from './pageCardArt'

const WIDTH = 1200
const HEIGHT = 630

interface CardWords {
  headline: string
  sub: string
  /** What it costs, in a few words. */
  price: string
}
interface PageCard {
  /** The page the picture belongs to. */
  path: string
  art: () => CardArt
  en: CardWords
  ko: CardWords
}

const FREE = { en: 'Free, no sign-in', ko: '무료, 로그인 없이' }
const FREE_QUESTIONS = Math.floor(SIGNUP_BONUS_CREDITS / CREDIT_COSTS.compatibilityTurn)

export const PAGE_CARDS = {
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
      sub: 'Your question, both birth charts, one written answer.',
      price: `${FREE_QUESTIONS} free questions with a new account`,
    },
    ko: {
      headline: '두 사람에 대해 물어보세요',
      sub: '두 사람의 차트를 함께 보고 글로 답해요.',
      price: `새 계정은 ${FREE_QUESTIONS}번 무료`,
    },
  },
  'tarot-daily': {
    path: '/tarot/daily',
    art: oneCard,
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
  const art = card.art()
  const korean =
    locale === 'ko' ? await loadOgFonts(words.headline, words.sub, words.price, address) : []

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        position: 'relative',
        color: INK,
        fontFamily: `${FONT.sans}, NotoKR`,
        ...paperStyle('day', PAPER),
      }}
    >
      <img
        src={svgUri(paperMarksSvg(WIDTH, HEIGHT, 'day', 9))}
        alt=""
        width={WIDTH}
        height={HEIGHT}
        style={{ position: 'absolute', top: 0, left: 0 }}
      />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: 660,
          padding: '64px 0 60px 72px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ display: 'flex', width: 18, height: 18, background: SEAL }} />
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 600 }}>DestinyPal</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
          <div
            style={{
              display: 'flex',
              fontFamily: `${FONT.serif}, HeavyKR`,
              fontWeight: 500,
              fontSize: 82,
              lineHeight: 1.04,
              letterSpacing: -1,
            }}
          >
            {words.headline}
          </div>
          <div style={{ display: 'flex', fontSize: 32, lineHeight: 1.38, color: INK_2 }}>
            {words.sub}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', fontSize: 28, fontWeight: 600 }}>{words.price}</div>
          <div style={{ display: 'flex', fontSize: 26, color: INK_3 }}>{address}</div>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingRight: 48,
        }}
      >
        <img src={svgUri(art.svg)} alt="" width={art.width} height={art.height} />
      </div>
    </div>,
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: [...inkFonts(), ...korean],
      // One day: a picture may change with a release, and its address stays the same.
      headers: { 'Cache-Control': 'public, max-age=86400' },
    }
  )
}
