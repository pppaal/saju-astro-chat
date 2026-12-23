// src/components/tarot/table/fonts.ts
//
// 잉크 카드와 같은 글씨(라틴 부분집합, 네 벌 합쳐 약 82KB). 한글은 이 글꼴에 없어 시스템 글꼴로 나온다.
// preload 를 끈다 — 켜면 TAROT_TABLE 이 꺼진 /tarot 에서도 브라우저가 미리 받는다.

import localFont from 'next/font/local'

export const inkSerif = localFont({
  src: [
    {
      path: '../../../lib/social/cardDesign/ink/fonts/InkSerif-500.ttf',
      weight: '500',
      style: 'normal',
    },
    {
      path: '../../../lib/social/cardDesign/ink/fonts/InkSerif-Italic.ttf',
      weight: '500',
      style: 'italic',
    },
  ],
  display: 'swap',
  variable: '--ink-serif',
  preload: false,
})

export const inkSans = localFont({
  src: [
    {
      path: '../../../lib/social/cardDesign/ink/fonts/InkSans-400.ttf',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../../../lib/social/cardDesign/ink/fonts/InkSans-600.ttf',
      weight: '600',
      style: 'normal',
    },
  ],
  display: 'swap',
  variable: '--ink-sans',
  preload: false,
})
