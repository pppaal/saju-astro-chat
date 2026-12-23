import type { InkPrint } from '../types'

// Made by scripts/tarot/ink-card-to-ts.mjs from the drawing. Do not edit by hand.
const print: InkPrint = {
  id: 'phone',
  tint: 'fire',
  seed: 41,
  height: 296,
  alt: { en: 'A phone lying in an open drawer.', ko: '열린 서랍 안에 놓인 휴대폰.' },
  ops: [
    'line 7 M36 96 L564 92',
    'line 6 M70 96 L84 262',
    'line 6 M530 94 L518 262',
    'knock M112 128 L488 126 L532 236 L70 240 Z',
    'line 6 M112 128 L488 126 L532 236 L70 240 Z',
    'solid 0 M126 138 L476 136 L500 200 L100 204 Z',
    'knock M232 150 L352 146 Q362 146 365 155 L379 192 Q381 200 371 201 L230 205 Q219 205 221 195 L223 159 Q224 150 232 150 Z',
    'tint M232 150 L352 146 Q362 146 365 155 L379 192 Q381 200 371 201 L230 205 Q219 205 221 195 L223 159 Q224 150 232 150 Z',
    'line 5 M232 150 L352 146 Q362 146 365 155 L379 192 Q381 200 371 201 L230 205 Q219 205 221 195 L223 159 Q224 150 232 150 Z',
    'line 3.5 M240 160 L346 157 L357 191 L234 194 Z',
    'knock M66 238 L534 234 L528 284 L74 286 Z',
    'line 6 M66 238 L534 234 L528 284 L74 286 Z',
    'solid 0 M283 260 A17 9 0 1 0 317 260 A17 9 0 1 0 283 260 Z',
    'white 4 M404 150 q12 -3 22 0 M412 164 q14 -3 28 0',
    'white 4 M140 158 L196 156 M134 172 L190 170 M130 186 L180 184',
  ],
}

export default print
