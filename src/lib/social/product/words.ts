// src/lib/social/product/words.ts
//
// Every word of the example card. Nothing here is written by an AI: sentences from tables, with values that
// facts.ts took from our own pages. No price, no promise, nobody real. Pure.

import type { ProductCard } from './types'

type Product = ProductCard['product']

/** The page that makes the same thing for the reader. */
export const PRODUCT_PATHS: Record<Product, string> = {
  year: '/2027',
  calendar: '/calendar',
  couple: '/compatibility/free',
  card: '/tarot/daily',
}

/** The sentence before the link in our own reply under the card. */
export const PRODUCT_REPLIES: Record<Product, readonly [string, string]> = {
  year: [
    'That was a made-up person. A free first look at your own 2027, from your birth date:',
    'The example is made up, the dates are calculated. Yours, free to look at:',
  ],
  calendar: [
    'That was a made-up person. Your own month, day by day, free:',
    'The example is made up, the days are calculated. Your month, free:',
  ],
  couple: [
    'That was a made-up couple. Two birthdays and you see your own, free:',
    'The example is made up, the numbers are calculated. Yours, free:',
  ],
  card: [
    "That was somebody else's card. Yours for today is here, free:",
    'One card a day, free. Yours is still face down:',
  ],
}
