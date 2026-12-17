/**
 * 글로벌 헤더(GlobalHeader)의 색 — 페이지 바탕이 밝은지 어두운지에 맞춘다.
 *
 * 헤더는 화면 위에 떠 있는(fixed) 투명 막대라, 크림색 페이지 위에서 흰 글자(☰ · DestinyPal)를 쓰면
 * 대비가 1.1:1 쯤으로 거의 안 보였다(사이트 점검 FX-11: /free · /faq · /fortune · /tarot/cards).
 * 밝은 바탕 페이지는 여기 목록에 올려 진한 글자(light 테마)를 쓴다.
 *
 * 순수 함수 — 경로만 본다(테스트가 목록을 잠근다).
 */

export type HeaderTheme = 'cosmic' | 'light'

/** 바탕이 밝은(크림 · 흰) 페이지 — 정확히 그 경로이거나 그 아래 경로. */
const LIGHT_PAGE_PREFIXES = [
  '/profile',
  '/compatibility',
  '/policy',
  '/contact',
  '/free',
  '/faq',
  '/fortune',
  '/tarot/cards',
] as const

/** 바탕이 밝은 페이지 — 정확히 그 경로만(아래 경로는 자기 화면이 따로 있다). */
const LIGHT_PAGE_EXACT = ['/year-report'] as const

export function headerThemeForPath(pathname: string | null | undefined): HeaderTheme {
  if (!pathname) return 'cosmic'
  if ((LIGHT_PAGE_EXACT as readonly string[]).includes(pathname)) return 'light'
  const light = LIGHT_PAGE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  return light ? 'light' : 'cosmic'
}
