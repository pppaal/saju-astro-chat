// Horse: head and neck in profile, mane falling down the crest (kept from the approved design sample;
// the 2026 year animal gets the portrait).
import { C_DARK } from '../svg'
import type { AnimalArt } from './types'

export const HORSE: AnimalArt = {
  seed: 13,
  accent: `<path d="M265 500 C258 430 240 375 205 345 C180 325 140 322 118 312 C92 300 92 262 118 248 C160 222 200 182 228 140 L236 92 L270 128 C335 140 395 205 415 280 C432 345 440 420 452 500 Z"/>`,
  ink: [
    `<path d="M265 500 C258 430 240 375 205 345 C180 325 140 322 118 312 C92 300 92 262 118 248 C160 222 200 182 228 140 L236 92 L270 128 C335 140 395 205 415 280 C432 345 440 420 452 500"/>`,
    // inner ear
    `<path d="M240 110 L252 134" stroke-width="6"/>`,
    // mane strands (falling to the right of the crest)
    `<path d="M268 126 C306 104 338 112 346 136"/>`,
    `<path d="M304 150 C350 134 380 150 384 178"/>`,
    `<path d="M338 196 C384 184 414 206 414 234"/>`,
    `<path d="M366 246 C408 240 436 266 432 294"/>`,
    `<path d="M384 302 C422 302 448 330 442 358"/>`,
    `<path d="M398 360 C436 364 458 394 450 420"/>`,
    // forelock
    `<path d="M232 138 C214 152 210 174 226 186" stroke-width="6"/>`,
    // eye
    `<path d="M198 212 C208 200 228 200 236 212 C226 220 208 220 198 212 Z" fill="${C_DARK}"/>`,
    // nostril + mouth
    `<path d="M118 272 C124 262 136 264 134 276" stroke-width="6"/>`,
    `<path d="M98 292 C112 297 126 297 140 292" stroke-width="6"/>`,
    // jowl (the round back of the jaw), convex towards the throat so it never reads as a smile
    `<path d="M232 232 C262 256 262 306 226 328" stroke-width="7"/>`,
    // collar line at the base of the neck
    `<path d="M262 500 L456 500"/>`,
  ].join(''),
}
