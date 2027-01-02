// src/lib/social/product/types.ts
//
// What the example card shows. It is stored in the draft (src/lib/social/types.ts, DraftExtra), so the picture is drawn
// from it and nothing is calculated again. Types only.

/** One result of our own calculation for a made-up person. */
export interface ProductCard {
  product: 'year' | 'calendar' | 'couple' | 'card'
  /** The made-up person or people, as they stand in the picture. Never somebody real. */
  who: string
  title: string
  /** Two or three short plain sentences, top to bottom. */
  lines: string[]
  /** For people who cannot see the picture. Also the `alt_text` of the post. */
  alt: string
}
