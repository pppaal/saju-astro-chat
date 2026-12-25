// /calendar 링크 미리보기(1200×630). 개인 데이터 없음: 날의 열세 가지 종류 그림과 세 가지 표시뿐이다 —
// 출생 쿼리가 붙은 /calendar 도 같은 그림이다(미리보기가 그 사람의 달을 드러내지 않게). 요청 · 시계를 읽지
// 않고 빌드 때 한 번 그린다.

import type { ReactNode } from 'react'
import { ImageResponse } from 'next/og'
import { enabledLocale } from '@/i18n/localeSwitch'
import { KIND_IDS } from '@/lib/calendar-engine/plain/dayKindRules'
import { DAY_GROUND, kindArt } from '@/lib/share/kindArt'
import { MarkPicture } from '@/lib/share/monthPicture'
import { loadOgFonts } from '@/lib/share/ogFont'
import { PAPER_CARD_SIZE, PaperCard } from '@/lib/share/paperCard'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'

export const dynamic = 'force-static'
export const size = PAPER_CARD_SIZE
export const contentType = 'image/png'
export const alt =
  'DestinyPal fortune calendar: small pictures of what a day can be good for, such as a date, work or a trip'

const COPY = {
  en: {
    headline: 'What is each day good for?',
    sub: 'Your own days, from Korean saju and Western astrology.',
    price: 'Free, no sign-in',
  },
  ko: {
    headline: '날마다 뭐 하기 좋을까요?',
    sub: '한국 사주와 서양 점성술로 내 날들을 봐요.',
    price: '무료, 로그인 없이',
  },
} as const
const ADDRESS = 'destinypal.com/calendar'

/** Thirteen kinds of days and the three marks: four rows of four. */
const TILE = 112
const GAP = 10
const MARKS = ['best', 'good', 'easy'] as const

function Tile({ ground, children }: { ground: string; children: ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: TILE,
        height: TILE,
        borderRadius: 6,
        background: ground,
      }}
    >
      {children}
    </div>
  )
}

export default async function Image() {
  const locale = enabledLocale('en') === 'ko' ? 'ko' : 'en'
  const { headline, sub, price } = COPY[locale]
  const korean = locale === 'ko' ? await loadOgFonts(headline, sub, price) : []
  const kinds = await Promise.all(KIND_IDS.map((kind) => kindArt({ kind }, 'none', TILE)))
  return new ImageResponse(
    <PaperCard
      headline={headline}
      sub={sub}
      price={price}
      address={ADDRESS}
      picture={
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: GAP, width: 4 * TILE + 3 * GAP }}>
          {kinds.map(
            (art, i) =>
              art && (
                <Tile key={KIND_IDS[i]} ground={DAY_GROUND.good}>
                  <img src={art.src} alt="" width={TILE} height={TILE} />
                </Tile>
              )
          )}
          {MARKS.map((mark) => (
            <Tile key={mark} ground={DAY_GROUND[mark]}>
              <MarkPicture mark={mark} side={62} />
            </Tile>
          ))}
        </div>
      }
    />,
    { ...size, fonts: [...inkFonts(), ...korean] }
  )
}
