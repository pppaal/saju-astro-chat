// src/components/tarot/table/fonts.ts
//
// 상의 글씨는 사이트의 두 글꼴이다(components/site/fonts.ts). 사이트에 없는 기울인 글씨 한 벌만 여기서 더한다.
// 리더가 손님의 말을 되받을 때와 자리 이름에 쓴다. 한글은 이 글꼴들에 없어 시스템 글꼴로 나온다.
// preload 를 끈다 — 켜면 TAROT_TABLE 이 꺼진 /tarot 에서도 브라우저가 미리 받는다.

import localFont from 'next/font/local'

const italic = localFont({
  src: '../../../lib/social/cardDesign/ink/fonts/InkSerif-Italic.ttf',
  weight: '500',
  style: 'italic',
  display: 'swap',
  variable: '--ink-italic',
  preload: false,
})

/** 상의 맨 바깥에 붙인다. css 에서는 var(--italic). */
export const inkItalic = italic.variable

/* 캔버스는 css 변수를 모른다. tokens.css 의 이름을 그대로 적는다. */
const HANGUL = "'Apple SD Gothic Neo'"

/** 카드에 찍는 이름과 숫자. */
export const PRINT_SERIF = `'Site Headline', ${HANGUL}, 'Noto Serif KR', serif`
export const PRINT_ITALIC = `${italic.style.fontFamily}, ${HANGUL}, 'Noto Serif KR', serif`
export const PRINT_SANS = `'Site Text', ${HANGUL}, 'Noto Sans KR', sans-serif`
