// src/app/2027/opengraph-image.tsx
//
// /2027 링크 미리보기(1200×630) — 성장 계획 #5. 엔진의 입춘 순간(ipchunUtcOf — 출생 정보 없이 누구에게나 같은
// 순간)을 이름 붙은 한 존의 시계로 적는다: "Your 2027 starts Wed, Feb 3, 8:46 PM ET". 링크 미리보기는 보는
// 사람의 존을 모르므로 'your time' 이라고 하지 않고 존 이름(Eastern time)을 밝히고, 같은 순간을 다른 두 시계로
// 한 줄 더 적는다. 출생 쿼리가 붙은 /2027 도 같은 그림이다(개인 결과를 미리보기에 싣지 않는다). 빌드 때 한 번
// 그린다(bandArt 가 public/ 의 그림을 읽는다).

import { ImageResponse } from 'next/og'
import { enabledLocale } from '@/i18n/localeSwitch'
import { bandArt } from '@/lib/share/bandArt'
import { loadOgFonts } from '@/lib/share/ogFont'
import { PAPER_CARD_SIZE, PaperCard } from '@/lib/share/paperCard'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'
import { year2027OgText } from './yearOgText'

export const dynamic = 'force-static'
export const size = PAPER_CARD_SIZE
export const contentType = 'image/png'
export const alt = 'Your 2027 starts at Ipchun, the Korean new year'

export default async function Image() {
  const locale = enabledLocale('en') === 'ko' ? 'ko' : 'en'
  const words = year2027OgText(locale)
  const korean = locale === 'ko' ? await loadOgFonts(...Object.values(words)) : []
  return new ImageResponse(<PaperCard {...words} picture={await bandArt('goat')} />, {
    ...size,
    fonts: [...inkFonts(), ...korean],
  })
}
