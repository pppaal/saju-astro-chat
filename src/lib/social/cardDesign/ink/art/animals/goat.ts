// Goat: head and neck in profile (kept from the approved design sample; the 2027 year animal gets the
// portrait), horn sweeping back, calm eye, soft beard tuft.
import { C_DARK } from '../svg'
import type { AnimalArt } from './types'

const GOAT_OUT = `M262 540 C258 490 250 452 236 424 C222 400 196 392 170 392 C150 392 130 384 118 370 C106 356 98 340 98 324 C98 304 112 292 126 280 C152 256 176 230 204 208 C228 190 252 184 276 190 C314 200 346 226 372 262 C404 308 422 380 432 450 C436 482 438 512 440 540`
export const GOAT: AnimalArt = {
  seed: 21,
  accent: `<path d="${GOAT_OUT} Z"/><path d="M236 194 C232 132 282 92 346 98 C404 104 432 150 412 196 C404 214 384 222 368 212 C384 182 372 146 340 140 C298 134 268 160 262 200 Z"/>`,
  ink: [
    `<path d="${GOAT_OUT}"/>`,
    // horn: a thick crescent sweeping up and back, with growth ridges
    `<path d="M236 194 C232 132 282 92 346 98 C404 104 432 150 412 196 C404 214 384 222 368 212 C384 182 372 146 340 140 C298 134 268 160 262 200"/>`,
    `<path d="M262 150 L284 166 M292 120 L304 144 M330 104 L332 136 M370 108 L360 140 M402 130 L380 152" stroke-width="5"/>`,
    // ear: long, held out sideways behind the horn
    `<path d="M282 214 C318 220 352 238 372 262 C340 266 304 254 282 236"/>`,
    // eye: horizontal pupil, relaxed upper lid
    `<path d="M178 264 C190 254 210 254 222 264 C210 272 190 272 178 264 Z"/>`,
    `<path d="M190 264 L210 264" stroke="${C_DARK}" stroke-width="7"/>`,
    `<path d="M172 254 C188 244 210 244 228 252" stroke-width="5"/>`,
    // nostril + mouth
    `<path d="M112 318 C116 308 128 308 130 318" stroke-width="6"/>`,
    `<path d="M104 350 C120 360 140 364 160 358" stroke-width="6"/>`,
    // beard: a soft tuft under the chin
    `<path d="M150 392 C146 420 150 446 164 470 M164 394 C166 420 176 442 190 458 M138 390 C130 412 130 432 136 450" stroke-width="7"/>`,
    // neck fold
    `<path d="M300 300 C322 340 330 380 326 420" stroke-width="6"/>`,
  ].join(''),
}
