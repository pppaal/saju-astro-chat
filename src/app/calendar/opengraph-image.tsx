// src/app/calendar/opengraph-image.tsx
//
// /calendar 링크 미리보기(1200×630) — 성장 계획 #5. 쉬운 달력 한 달의 모양(날 표시 칸)을 그대로 보여 준다.
// 개인 데이터 없음: 칸은 고정된 예시 달(EXAMPLE_MARKS — 엔진이 합성(가상) 출생 하나로 만든 한 달의 표시를 글자로
// 옮긴 것, 출생 정보 · 이름 · 날짜 없음)이고 "Example month" 라고 적는다. 출생 쿼리가 붙은 /calendar 도 같은 그림이다
// (미리보기가 그 사람의 달을 드러내지 않게). 요청 · 시계를 읽지 않는 정적 이미지.

import { ImageResponse } from 'next/og'
import { enabledLocale } from '@/i18n/localeSwitch'
import { decodeMarks } from '@/lib/share/dayMarks'
import { MonthPicture, monthPictureWords } from '@/lib/share/monthPicture'
import { loadOgFonts } from '@/lib/share/ogFont'
import { PAPER_CARD_SIZE, PaperCard } from '@/lib/share/paperCard'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'

export const size = PAPER_CARD_SIZE
export const contentType = 'image/png'
export const alt =
  'DestinyPal fortune calendar: an example month of good days and take-it-easy days'

/** 예시 달 — 31일, 화요일 시작. 표시 코드는 dayMarks(b 최고 · g 좋음 · m 들쭉날쭉 · o 보통 · e 쉬어 가기). */
const EXAMPLE_MARKS = 'gggmoeegmgebgeeomemmeggogmeooem'
const EXAMPLE_FIRST_DOW = 2

const COPY = {
  en: {
    headline: 'Your good days, every month',
    sub: 'From Korean saju and your birth chart, with the reason behind each day.',
    price: 'Free, no sign-in',
    example: 'Example month',
  },
  ko: {
    headline: '매달 좋은 날과 쉬어 갈 날',
    sub: '한국 사주와 내 출생 차트로, 날마다 그 이유까지.',
    price: '무료, 로그인 없이',
    example: '예시 달',
  },
} as const
const ADDRESS = 'destinypal.com/calendar'

export default async function Image() {
  const locale = enabledLocale('en') === 'ko' ? 'ko' : 'en'
  const { headline, sub, price, example } = COPY[locale]
  const korean =
    locale === 'ko'
      ? await loadOgFonts(headline, sub, price, example, ...monthPictureWords(locale))
      : []
  return new ImageResponse(
    <PaperCard
      headline={headline}
      sub={sub}
      price={price}
      address={ADDRESS}
      picture={
        <MonthPicture
          locale={locale}
          title={example}
          kinds={decodeMarks(EXAMPLE_MARKS) ?? []}
          firstDow={EXAMPLE_FIRST_DOW}
        />
      }
    />,
    { ...size, fonts: [...inkFonts(), ...korean] }
  )
}
