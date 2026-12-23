import type { InkPrint } from '../types'

// Made by scripts/tarot/ink-card-to-ts.mjs from the drawing. Do not edit by hand.
const print: InkPrint = {
  id: 'page',
  tint: 'fire',
  seed: 43,
  height: 296,
  alt: {
    en: 'A page with one line circled, a pencil beside it, daylight from a window.',
    ko: '한 줄에 동그라미를 친 종이와 연필, 창으로 들어오는 햇빛.',
  },
  ops: [
    'tint M36 20 L250 20 L560 276 L190 276 Z',
    'knock M208 58 L430 46 L470 262 L226 276 Z',
    'line 6 M208 58 L430 46 L470 262 L226 276 Z',
    'untint M208 58 L430 46 L470 262 L226 276 Z',
    'line 4.5 M236 100 l122 -6',
    'line 4.5 M239 132 l96 -6',
    'line 4.5 M242 164 l128 -6',
    'line 4.5 M245 196 l70 -6',
    'line 4.5 M248 228 l110 -6',
    'line 4.5 M404 91 l26 -1.5',
    'line 4.5 M410 123 l26 -1.5',
    'line 4.5 M416 155 l26 -1.5',
    'line 4.5 M422 187 l26 -1.5',
    'line 4.5 M428 219 l26 -1.5',
    'line 4 M232 208 q70 -16 150 -10 q28 4 20 14 q-40 14 -150 14 q-30 -4 -18 -16',
    'knock M470 206 L540 96 L560 108 L492 220 L466 234 Z',
    'tint M470 206 L540 96 L560 108 L492 220 L466 234 Z',
    'line 5 M470 206 L540 96 L560 108 L492 220 L466 234 Z',
    'line 4 M482 200 L498 211',
    'solid 2 M466 234 L470 220 L478 226 Z',
    'line 6 M56 40 L56 208 L156 208 L156 40 Z',
    'line 5 M106 40 L106 208 M56 122 L156 122',
    'line 7 M40 216 L172 216',
  ],
}

export default print
