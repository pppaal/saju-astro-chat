// "Ink" design tokens: an almanac page printed in two inks on warm paper.

export type Element = 'wood' | 'fire' | 'earth' | 'metal' | 'water'

/** Paper + ink. Contrast (WCAG): INK on PAPER 14.8:1, INK_2 on PAPER 10.7:1, INK_3 on PAPER 5.3:1. */
export const PAPER = '#f3ede1'
export const PAPER_SHADE = '#e9e1d1' // panels / pillar cells
export const INK = '#1e1a16'
export const INK_2 = '#3a332b' // body copy
export const INK_3 = '#6a6055' // folio, small caps meta (>= 4.5:1 on PAPER)
export const RULE = '#1e1a16'

/** Night page (tarot, moon): deep blue-black ink as the "paper", cream as the "ink". */
export const NIGHT = '#1b2030'
export const NIGHT_INK = '#efe6d2' // 13.1:1 on NIGHT
export const NIGHT_INK_2 = '#cfc5b0' // 9.5:1 on NIGHT
export const NIGHT_INK_3 = '#a39a88' // 5.8:1 on NIGHT
export const NIGHT_ACCENT = '#d9b45a' // brass, 8.2:1 on NIGHT

/**
 * The five elements as a fixed colour system (the brand's own lane).
 * Mid-tones on purpose: black ink line work stays readable on top of them (INK on fill: water 3.8, fire 4.2,
 * wood 4.6, metal 6.9, earth 7.1 : 1), and they print as flat "second ink" fills, never gradients.
 * Never used for text.
 */
export const ELEMENT_INK: Record<Element, string> = {
  wood: '#5f8f62',
  fire: '#d0573a',
  earth: '#cf9f3c',
  metal: '#9fa4a8',
  water: '#4f78a8',
}
export const ELEMENT_LABEL: Record<Element, string> = {
  wood: 'Wood',
  fire: 'Fire',
  earth: 'Earth',
  metal: 'Metal',
  water: 'Water',
}
/**
 * Element "plates": about one post in three is printed on a full-bleed element colour instead of paper
 * (numerals, years, seasons), so the profile grid is not a beige wall. Paper-coloured type on the deep
 * tones; ink type on ochre. `deep` is the second ink for art on the plate. Contrast (text on bg):
 * wood 6.5 / 6.0 / 4.9, fire 5.8 / 5.4 / 4.8, water 7.8 / 7.3 / 5.8, earth 7.1 / 6.2 / 5.1 : 1.
 */
export type FieldKey = 'wood' | 'fire' | 'water' | 'earth'
export const FIELD: Record<
  FieldKey,
  { bg: string; ink: string; ink2: string; ink3: string; deep: string }
> = {
  // `deep` = the art's fill ink on this stock: a LIGHTER tint of the field (a two-colour print on
  // coloured paper). A darker fill read as a muddy blob at grid size.
  wood: { bg: '#2f5d3e', ink: '#f3ede1', ink2: '#e3e6d6', ink3: '#c9d3bf', deep: '#5f8366' },
  fire: { bg: '#9f3721', ink: '#f3ede1', ink2: '#f6e3d6', ink3: '#f1d6c6', deep: '#c26a52' },
  water: { bg: '#244a74', ink: '#f3ede1', ink2: '#e2e6ee', ink3: '#c6d0de', deep: '#56769a' },
  earth: { bg: '#cf9f3c', ink: '#1e1a16', ink2: '#2d2519', ink3: '#3e3322', deep: '#e6c886' },
}

/** Seal (dojang) red. PAPER on SEAL = 4.95:1. */
export const SEAL = '#b8382a'

export const FONT = {
  serif: 'InkSerif', // Newsreader 72pt (display optical size) 500 + italic
  sans: 'InkSans', // Instrument Sans 400 / 600
  hanja: 'InkHanja', // Noto Serif KR 900, pre-subset to stems, branches and element characters
} as const

export const SIZE = {
  feed: { width: 1080, height: 1350 }, // 4:5, the only feed ratio we publish
  story: { width: 1080, height: 1920 }, // 9:16
} as const

/**
 * Safe areas.
 * feed: the profile grid shows a 3:4 centre crop (about 34px lost per side), so keep text >= 84px from the sides.
 * story: Instagram's header (avatar, progress bar) covers the top ~250px and the reply bar the bottom ~340px.
 */
export const SAFE = {
  feed: { x: 84, top: 72, bottom: 72 },
  story: { x: 96, top: 260, bottom: 350 },
  /** Reels: the Reels UI covers the top ~250 and bottom ~320 and the right ~120; the 3:4 grid tile shows y 240-1680. */
  reel: { x: 96, top: 300, bottom: 330, right: 150 },
} as const

/** Type scale on a 1080-wide canvas. Phone renders at ~0.36x, so 36px body -> 13px on screen. */
export const TYPE = {
  coverHead: 118, // <= 6 words; ~42px on a phone, ~15px in a grid tile
  pageHead: 104,
  slideHead: 84,
  storyHead: 108,
  kicker: 50, // serif italic
  body: 38,
  small: 30,
  caps: 27, // letter-spaced caps (eyebrows, masthead)
  folio: 27,
} as const
