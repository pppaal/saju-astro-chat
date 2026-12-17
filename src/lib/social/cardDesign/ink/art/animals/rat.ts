// Rat: side view, crouched, long tail (kept from the approved design sample).
import { C_DARK } from '../svg'
import type { AnimalArt } from './types'

export const RAT: AnimalArt = {
  seed: 5,
  accent: `<path d="M110 330 C140 300 185 275 230 268 C280 225 400 215 470 270 C530 318 520 430 445 452 L270 452 C215 452 185 420 175 395 C155 372 128 352 110 330 Z"/>`,
  ink: [
    // body
    `<path d="M110 330 C140 300 185 275 230 268 C280 225 400 215 470 270 C530 318 520 430 445 452 L270 452 C215 452 185 420 175 395 C155 372 128 352 110 330 Z"/>`,
    // ear + inner ear
    `<path d="M226 266 C200 222 238 188 274 206 C298 220 296 252 272 266"/>`,
    `<path d="M243 248 C238 230 252 218 266 228"/>`,
    // eye, nose
    `<circle cx="186" cy="316" r="9" fill="${C_DARK}" stroke="none"/>`,
    `<circle cx="113" cy="330" r="8" fill="${C_DARK}" stroke="none"/>`,
    // whiskers
    `<path d="M150 338 L72 318 M150 345 L68 350 M152 352 L86 384" stroke-width="5"/>`,
    // haunch + hind foot
    `<path d="M392 452 C362 436 356 396 392 372 C424 352 466 376 462 418"/>`,
    `<path d="M404 452 L462 457"/>`,
    // front paws
    `<path d="M214 452 C214 466 236 466 238 452"/>`,
    // tail
    `<path d="M506 398 C566 420 580 486 532 510 C482 536 382 522 300 518 C258 516 232 524 222 542"/>`,
  ].join(''),
}
