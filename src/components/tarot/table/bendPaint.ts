// src/components/tarot/table/bendPaint.ts
//
// bend.ts 가 계산한 모양대로 휘는 카드를 캔버스에 그린다. 뒷면과 빈 앞면 두 장을 미리 만들어 두고,
// 장면마다 가는 띠로 잘라 옮겨 붙인다.

import { INK_COLORS, makeCanvas } from '@/lib/tarot/inkDeck/press'
import { bendOf, type Bend } from './bend'

export interface Bender {
  /** 화면에 놓을 캔버스의 크기(px). 카드 가운데에 맞춘다. */
  readonly width: number
  readonly height: number
  readonly sharp: number
  /** amount 0..1 · side 는 어느 모서리가 들리는지. */
  draw(ctx: CanvasRenderingContext2D, amount: number, side: 1 | -1): Bend
}

const EDGE = 'rgba(90, 64, 34, 0.4)'
const SHADE = '40, 24, 12'
const SHINE = '255, 250, 238'

/** 모서리가 둥근 종이 한 장. 뒷면이면 그 그림을 얹는다. */
function sheet(w: number, h: number, picture: HTMLCanvasElement | null, sharp: number) {
  const canvas = makeCanvas(w, h)
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const r = w * 0.047
  ctx.beginPath()
  ctx.moveTo(r, 0)
  ctx.arcTo(w, 0, w, h, r)
  ctx.arcTo(w, h, 0, h, r)
  ctx.arcTo(0, h, 0, 0, r)
  ctx.arcTo(0, 0, w, 0, r)
  ctx.closePath()
  ctx.clip()
  ctx.fillStyle = INK_COLORS.stock
  ctx.fillRect(0, 0, w, h)
  if (picture) ctx.drawImage(picture, 0, 0, w, h)
  ctx.lineWidth = sharp
  ctx.strokeStyle = EDGE
  ctx.stroke()
  return canvas
}

/** 못 그리는 브라우저면 null. w = 카드 폭(px), room = 쓸 수 있는 폭. */
export function benderFor(w: number, room: number, back: HTMLCanvasElement | null): Bender | null {
  const h = w / 0.6
  const sharp = Math.min(window.devicePixelRatio || 1, 2)
  const R = Math.ceil(Math.hypot(w, h) / 2)
  // 기울여 자를 수 있게 돌려 놓는 두 장
  const sides = [back, null].map((picture) => {
    const turned = makeCanvas(2 * R * sharp, 2 * R * sharp).getContext('2d')
    return { paper: sheet(w * sharp, h * sharp, picture, sharp), turned }
  })
  const [under, over] = sides
  if (!under.turned || !over.turned) return null
  const [a, b] = [under.turned, over.turned]

  const lay = (
    ctx: CanvasRenderingContext2D,
    paper: HTMLCanvasElement,
    turn: number,
    side: number
  ) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.setTransform(sharp, 0, 0, sharp, R * sharp, R * sharp)
    ctx.rotate(turn)
    ctx.scale(side, 1)
    ctx.drawImage(paper, -w / 2, -h / 2, w, h)
    ctx.setTransform(sharp, 0, 0, sharp, R * sharp, R * sharp)
    // 그늘은 종이 위에만
    ctx.globalCompositeOperation = 'source-atop'
  }

  /** 그늘과 빛을 종이에 입힌다. 띠마다 칠하면 이음매가 줄무늬로 보여서 한 번에 이어 칠한다. */
  const shadeSheets = ({ strips, halfWidth: N, step }: Bend) => {
    const paints = [a, b, a].map((ctx) => ctx.createLinearGradient(-N, 0, N, 0))
    for (const { back: isBack, from, shade, shine } of strips) {
      const at = Math.max(0, Math.min(1, (from + step / 2 + N) / (2 * N)))
      paints[isBack ? 0 : 1].addColorStop(at, `rgba(${SHADE}, ${shade.toFixed(3)})`)
      if (isBack) paints[2].addColorStop(at, `rgba(${SHINE}, ${Math.max(0, shine).toFixed(3)})`)
    }
    paints.forEach((paint, i) => {
      const ctx = i === 1 ? b : a
      ctx.fillStyle = paint
      ctx.fillRect(-R, -R, 2 * R, 2 * R)
    })
  }

  const width = Math.min(room + 40, w * 2.1)
  const height = h * 1.5
  return {
    width,
    height,
    sharp,
    draw(ctx, amount, side) {
      const bend = bendOf(amount, w, h)
      lay(a, under.paper, -bend.slant, side)
      lay(b, over.paper, bend.slant, side)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
      ctx.setTransform(sharp, 0, 0, sharp, (width / 2) * sharp, (height / 2) * sharp)
      ctx.scale(side, 1)
      ctx.rotate(bend.slant)
      shadeSheets(bend)
      const tall = bend.halfHeight + 1
      for (const { left, width: wide, zoom, back: isBack, from } of bend.strips) {
        if (wide < 0.05) continue
        ctx.drawImage(
          (isBack ? a : b).canvas,
          (from + R) * sharp,
          (R - tall) * sharp,
          bend.step * sharp,
          2 * tall * sharp,
          left - 0.35,
          -tall * zoom,
          wide + 0.7,
          2 * tall * zoom
        )
      }
      return bend
    },
  }
}
