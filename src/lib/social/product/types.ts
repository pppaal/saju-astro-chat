// src/lib/social/product/types.ts
//
// What the example card shows. It is stored in the draft (src/lib/social/types.ts, DraftExtra), so the picture is drawn
// from it and nothing is calculated again. Types only.

import type { ToonActor, ToonAnimal, ToonGround } from '../toon/types'

/** Somebody in the picture: the animal of the birth year, with a face that fits the result. */
export type ProductActor = Pick<ToonActor, 'face'> & { who: ToonAnimal }

/** One letter per day of the month: best, good, easy (a day to take it easy), or nothing special. */
export type MonthMark = 'b' | 'g' | 'e' | '-'

/** What is drawn between the big letters and the sentences. Every number in it comes from our own page. */
export type ProductArt =
  | {
      kind: 'month'
      /** 'January' */
      name: string
      /** Weekday of the first, 0 = Sunday. */
      firstDow: number
      marks: MonthMark[]
    }
  | {
      kind: 'year'
      /** First month of the row, 0 = January. The saju year starts in February. */
      first: number
      /** Key weeks as parts of the twelve months (0 to 12). `lit`: the first ones, the free part of the page. */
      weeks: Array<{ from: number; to: number; lit: boolean }>
      /** Part of life of the first key weeks, one short word: 'home'. */
      word: string
    }
  | { kind: 'couple'; score: number; bars: Array<{ label: string; score: number }> }
  | { kind: 'card'; card: number; reversed: boolean }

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
  /** What is drawn. Missing in a card of somebody else's hand: then only the words are drawn. */
  art?: ProductArt
  /** One or two animals. */
  actors?: ProductActor[]
  ground?: ToonGround
}
