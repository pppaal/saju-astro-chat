/* ============================================================
   /calendar/* — 라우트 전용 layout: 첫 화면의 문(firstScreen.tsx).

   글꼴은 사이트의 두 글꼴뿐이다(components/site/fonts.ts, 우리가 직접 준다). 아래 CDN 네 글꼴은 예전
   5-tier 화면(킬 스위치 CALENDAR_V2=off)에서만 건다: Newsreader(제목) · Gowun Batang(한글 본문) ·
   Gowun Dodum(칩 · 라벨) · IBM Plex Mono(눈금).
   ============================================================ */

import type { ReactNode } from 'react'
import { EarlyFonts } from '@/components/calendar/EarlyFonts'
import { calendarV2Enabled } from '@/lib/config/calendarV2'
import { FirstScreenGate } from './firstScreen'

/** 예전 5-tier 화면의 4 종. */
const TIER_FONTS = [
  'family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,600;0,6..72,700;1,6..72,400',
  'family=Gowun+Batang:wght@400;700',
  'family=Gowun+Dodum',
  'family=IBM+Plex+Mono:wght@400;500;600',
]

export default function DestinypalLayout({ children }: { children: ReactNode }) {
  if (calendarV2Enabled()) {
    return (
      <>
        <EarlyFonts />
        <FirstScreenGate>{children}</FirstScreenGate>
      </>
    )
  }
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        rel="stylesheet"
        href={'https://fonts.googleapis.com/css2?' + [...TIER_FONTS, 'display=swap'].join('&')}
      />
      <FirstScreenGate>{children}</FirstScreenGate>
    </>
  )
}
