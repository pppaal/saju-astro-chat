// src/components/tarot/table/drawSharePicture.ts
//
// 공유 그림을 이 기기에서 그린다. 서버로 가는 것은 없다. 그림에는 카드 한 장, 리딩의 한 줄, 날짜만 있고
// 질문은 켰을 때만 들어온다(content.question). 이름은 어디에도 없다.

import {
  INK,
  INK_2,
  NIGHT,
  NIGHT_ACCENT,
  NIGHT_INK,
  NIGHT_INK_2,
  PAPER,
} from '@/lib/social/cardDesign/ink/tokens'
import { cardPicture } from '@/lib/tarot/cardPicture'
import { inkIdOf } from '@/lib/tarot/inkDeck/ids'
import { loadInkCard } from '@/lib/tarot/inkDeck/load'
import { INK_COLORS, makeCanvas } from '@/lib/tarot/inkDeck/press'
import type { FaceCard } from '@/lib/tarot/table/types'
import { PRINT_ITALIC, PRINT_SANS, PRINT_SERIF } from './fonts'
import grain from './grain.png'
import { pictureOf, pressAhead, waitForPrintFont } from './pressed'

export const SHARE_TONES = {
  paper: { paper: PAPER, ink: INK, soft: INK_2, name: INK_2 },
  red: { paper: '#9f3721', ink: PAPER, soft: '#f6e3d6', name: '#f6e3d6' },
  night: { paper: NIGHT, ink: NIGHT_INK, soft: NIGHT_INK_2, name: NIGHT_ACCENT },
} as const
export type ShareTone = keyof typeof SHARE_TONES

const WIDTH = 1080
/** post = 4:5 · story = 9:16. 스토리는 위아래를 앱의 단추가 가리므로 그만큼 비운다. */
export const SHARE_SHAPES = {
  post: { height: 1350, top: 72, foot: 72, size: 104 },
  story: { height: 1920, top: 250, foot: 260, size: 112 },
} as const
export type ShareShape = keyof typeof SHARE_SHAPES

export interface ShareContent extends FaceCard {
  readonly cardName: string
  /** 맨 위의 말: "One card from my reading". */
  readonly label: string
  readonly date: string
  readonly line: string
  /** 켰을 때만. */
  readonly question: string | null
  readonly tone: ShareTone
  readonly shape: ShareShape
}

const EDGE = 84
const ROOM = WIDTH - 2 * EDGE
const SITE = 'destinypal.com/tarot'

/** 낱말을 n 줄로 나누되 가장 긴 줄이 가장 짧아지게. */
export function balanced(
  words: readonly string[],
  n: number,
  measure: (text: string) => number
): string[] {
  if (n <= 1 || words.length <= 1) return [words.join(' ')]
  let best: { readonly widest: number; readonly lines: string[] } | null = null
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), ...balanced(words.slice(i), n - 1, measure)]
    const widest = Math.max(...lines.map(measure))
    if (!best || widest < best.widest) best = { widest, lines }
  }
  return best?.lines ?? [words.join(' ')]
}

/** 폭 안에 들어오는 가장 큰 글씨. 두 줄까지는 크게, 석 줄은 작아진 다음에만. */
export function fitLine(
  text: string,
  most: number,
  room: number,
  measure: (text: string, size: number) => number
): { readonly size: number; readonly lines: readonly string[] } {
  const words = text.split(/\s+/).filter(Boolean)
  for (let size = most; ; size -= 4) {
    for (const n of size >= 84 ? [1, 2] : [1, 2, 3]) {
      const lines = balanced(words, n, (t) => measure(t, size))
      if (Math.max(...lines.map((l) => measure(l, size))) <= room || size <= 44) {
        return { size, lines }
      }
    }
  }
}

/** 한 줄에 안 들어오는 질문은 낱말 끝에서 자르고 … 을 붙인다. */
export function quoted(question: string, fits: (text: string) => boolean): string {
  if (fits(`“${question}”`)) return `“${question}”`
  const words = question.split(' ')
  while (words.length > 1) {
    words.pop()
    if (fits(`“${words.join(' ')}…”`)) break
  }
  return `“${words.join(' ')}…”`
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

/** 그림 자료를 못 받으면 같은 카드를 미리 찍어 둔 그림으로. */
async function faceOf(card: FaceCard['card']): Promise<CanvasImageSource | null> {
  const id = inkIdOf(card.id)
  const ink = id && (await loadInkCard(id))
  if (!ink) {
    const printed = cardPicture(card.id, 'large', 'ink')
    return printed && loadImage(printed.src)
  }
  await pressAhead(ink, 640, () => true)
  return pictureOf(ink, 640)
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  face: CanvasImageSource | null,
  isReversed: boolean,
  x: number,
  y: number,
  h: number
): void {
  const w = h * 0.6
  const card = new Path2D()
  // iOS 15 에는 roundRect 가 없다. 그때는 모서리가 각진 카드가 된다.
  if (typeof card.roundRect === 'function') card.roundRect(-w / 2, -h / 2, w, h, w * 0.045)
  else card.rect(-w / 2, -h / 2, w, h)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(0.05)
  ctx.save()
  Object.assign(ctx, {
    shadowColor: 'rgba(40, 24, 10, 0.42)',
    shadowBlur: 34,
    shadowOffsetX: 10,
    shadowOffsetY: 18,
    fillStyle: INK_COLORS.stock,
  })
  ctx.fill(card)
  ctx.restore()
  ctx.clip(card)
  if (isReversed) ctx.rotate(Math.PI)
  if (face) ctx.drawImage(face, -w / 2, -h / 2, w, h)
  ctx.restore()
}

/** PNG 한 장. 캔버스를 못 쓰는 기기면 null. */
export async function makeSharePicture(content: ShareContent): Promise<Blob | null> {
  const { height, top, foot, size: biggest } = SHARE_SHAPES[content.shape]
  const canvas = makeCanvas(WIDTH, height)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  await Promise.all([
    waitForPrintFont(),
    ...[`italic 500 46px ${PRINT_ITALIC}`, `400 30px ${PRINT_SANS}`].map((font) =>
      document.fonts?.load(font).catch(() => undefined)
    ),
  ])
  const [face, dust] = await Promise.all([faceOf(content.card), loadImage(grain.src)])

  const tone = SHARE_TONES[content.tone]
  const bottom = height - foot
  const write = (font: string, color: string, text: string, x: number, y: number) => {
    ctx.font = font
    ctx.fillStyle = color
    ctx.fillText(text, x, y)
  }
  const rule = (y: number, thick: number) => ctx.fillRect(EDGE, y, ROOM, thick)

  ctx.fillStyle = tone.paper
  ctx.fillRect(0, 0, WIDTH, height)
  const pattern = dust && ctx.createPattern(dust, 'repeat')
  if (pattern) {
    ctx.globalAlpha = 0.8
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, WIDTH, height)
    ctx.globalAlpha = 1
  }

  write(`italic 500 46px ${PRINT_ITALIC}`, tone.ink, content.label, EDGE, top + 26)
  ctx.textAlign = 'right'
  write(`italic 500 46px ${PRINT_ITALIC}`, tone.soft, content.date, WIDTH - EDGE, top + 26)
  ctx.textAlign = 'left'
  ctx.fillStyle = tone.ink
  rule(top + 52, 5)
  rule(top + 62, 2)

  const measure = (text: string, size: number) => {
    ctx.font = `500 ${size}px ${PRINT_SERIF}`
    return ctx.measureText(text).width
  }
  const { size, lines } = fitLine(content.line, biggest, ROOM, measure)
  const last = bottom - 118 - (content.question ? 84 : 0)
  lines.forEach((line, i) => {
    const y = last - (lines.length - 1 - i) * size * 0.98
    write(`500 ${size}px ${PRINT_SERIF}`, tone.ink, line, EDGE, y)
  })
  const nameAt = last - (lines.length - 1) * size * 0.98 - size * 0.86 - 14
  write(`italic 500 48px ${PRINT_ITALIC}`, tone.name, content.cardName, EDGE, nameAt)

  const cardTop = top + 62
  const tall = nameAt + 14 - 78 - cardTop - 64
  drawCard(ctx, face, content.isReversed, WIDTH / 2 + 30, cardTop + 40 + tall / 2, tall)

  if (content.question) {
    ctx.font = `italic 500 42px ${PRINT_ITALIC}`
    const text = quoted(content.question, (t) => ctx.measureText(t).width <= ROOM)
    write(`italic 500 42px ${PRINT_ITALIC}`, tone.soft, text, EDGE, bottom - 104)
  }
  ctx.fillStyle = tone.ink
  rule(bottom - 62, 1.5)
  write(`500 40px ${PRINT_SERIF}`, tone.ink, 'DestinyPal', EDGE, bottom)
  ctx.textAlign = 'right'
  write(`400 30px ${PRINT_SANS}`, tone.soft, SITE, WIDTH - EDGE, bottom)
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}
