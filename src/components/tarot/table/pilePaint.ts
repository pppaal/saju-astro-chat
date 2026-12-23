// src/components/tarot/table/pilePaint.ts
//
// 더미를 캔버스 한 장에 그린다. 카드 그림은 미리 찍어 둔 조각(sprite)을 돌려 얹기만 한다 — 78장을
// 프레임마다 새로 그리지 않는다.

import { INK_COLORS, makeCanvas } from '@/lib/tarot/inkDeck/press'
import type { Pile, PileCard } from './pile'

/** 그림자 자리까지 있는 카드 한 장. w = 카드 자체의 폭(캔버스 픽셀). */
export interface Sprite {
  readonly canvas: HTMLCanvasElement
  readonly w: number
}

export interface PileSprites {
  /** 덱 속의 카드. 그림자가 없다(78겹이 쌓이면 새까매진다). */
  readonly inner: Sprite
  /** 덱의 맨 아래 · 맨 위, 그리고 손에 쥔 카드. */
  readonly big: Sprite
  /** 흩어진 낱장. */
  readonly loose: Sprite
  /** 부챗살처럼 촘촘히 겹친 낱장. 그림자가 겹겹이 쌓여 까만 띠가 되지 않을 만큼만 진다. */
  readonly faint: Sprite
  /** 첫 화면에 펼쳐 둔 카드. 아직 못 찍었으면 null. */
  readonly star: Sprite | null
}

function outline(ctx: CanvasRenderingContext2D, pad: number, w: number): void {
  const h = w / 0.6
  const r = w * 0.047
  ctx.beginPath()
  ctx.moveTo(pad + r, pad)
  ctx.arcTo(pad + w, pad, pad + w, pad + h, r)
  ctx.arcTo(pad + w, pad + h, pad, pad + h, r)
  ctx.arcTo(pad, pad + h, pad, pad, r)
  ctx.arcTo(pad, pad, pad + w, pad, r)
  ctx.closePath()
}

/** 뒷면 그림을 못 받았을 때: 두 줄 테두리만 있는 카드. 빈 상보다 낫고, 누르는 데는 지장이 없다. */
function plainBack(ctx: CanvasRenderingContext2D, pad: number, w: number): void {
  const h = w / 0.6
  ctx.strokeStyle = INK_COLORS.ink
  for (const [inset, line] of [
    [0.07, 0.02],
    [0.12, 0.008],
  ]) {
    ctx.lineWidth = w * line
    ctx.strokeRect(pad + w * inset, pad + w * inset, w * (1 - inset * 2), h - w * inset * 2)
  }
}

/** picture = 카드 앞면이나 뒷면(폭 3 : 높이 5). shade = 그림자의 진하기(0 이면 없다). */
export function makeSprite(picture: HTMLCanvasElement | null, w: number, shade: number): Sprite {
  const pad = Math.round(w * 0.09)
  const canvas = makeCanvas(w + pad * 2, w / 0.6 + pad * 2)
  const ctx = canvas.getContext('2d')
  if (!ctx) return { canvas, w }
  ctx.save()
  if (shade > 0) {
    ctx.shadowColor = `rgba(50, 32, 14, ${shade})`
    ctx.shadowBlur = pad * 0.8
    ctx.shadowOffsetX = pad * 0.16
    ctx.shadowOffsetY = pad * 0.26
  }
  outline(ctx, pad, w)
  ctx.fillStyle = INK_COLORS.stock
  ctx.fill()
  ctx.restore()

  ctx.save()
  outline(ctx, pad, w)
  ctx.clip()
  ctx.imageSmoothingQuality = 'high'
  if (picture) ctx.drawImage(picture, pad, pad, w, w / 0.6)
  else plainBack(ctx, pad, w)
  ctx.restore()

  ctx.lineWidth = Math.max(1, w / 160)
  ctx.strokeStyle = 'rgba(90, 64, 34, 0.4)'
  outline(ctx, pad, w)
  ctx.stroke()
  return { canvas, w }
}

/** 카드 가운데를 (x, y) 에 놓고 돌려 그린다. squeeze = 뒤집히는 동안의 가로 폭. */
function put(
  ctx: CanvasRenderingContext2D,
  sprite: Sprite,
  density: number,
  x: number,
  y: number,
  w: number,
  a: number,
  squeeze = 1
): void {
  const k = (w / sprite.w) * density
  const cos = Math.cos(a) * k
  const sin = Math.sin(a) * k
  ctx.setTransform(cos * squeeze, sin * squeeze, -sin, cos, x * density, y * density)
  ctx.drawImage(sprite.canvas, -sprite.canvas.width / 2, -sprite.canvas.height / 2)
}

/** density = 캔버스 픽셀 / CSS px. */
export function paintPile(
  ctx: CanvasRenderingContext2D,
  pile: Pile,
  sprites: PileSprites,
  density: number
): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  if (pile.shape === 'gone') return
  const seen = Math.max(0, Math.min(1, pile.seen.at))
  ctx.globalAlpha = seen

  const width = pile.width.at
  const packed = pile.shape === 'deck' || pile.shape === 'cut'
  const small = width * density <= sprites.loose.w * 1.25
  const loose = small ? sprites.loose : sprites.big
  const faint = small ? sprites.faint : sprites.inner
  const fan = pile.shape === 'fan'
  const rise = fan ? 30 : 9
  let lead: PileCard | null = null
  pile.order.forEach((c, i) => {
    if (c.out) return
    // 떼어 낸 윗부분의 맨 아래 카드에도 그림자가 있어야 떠 보인다.
    const leads = c.held && !lead
    if (leads) lead = c
    // 아직 떠나지 않은 카드는 겹쳐 있던 그대로 둔다.
    const sprite = packed
      ? i > 1 && !leads
        ? sprites.inner
        : sprites.big
      : (fan && c.up < 0.5) || c.wait > 0
        ? faint
        : loose
    // 부챗살에서는 카드가 제 방향으로 솟고, 흩어진 더미에서는 그냥 위로 들린다.
    const lift = c.up * rise
    const [ux, uy] = fan ? [Math.sin(c.a) * lift, Math.cos(c.a) * lift] : [0, lift]
    put(ctx, sprite, density, c.x + ux, c.y - uy, width * c.zoom * (1 + c.up * 0.1), c.a)
  })

  const { star } = pile
  if (!star.shown || !sprites.star) return
  const turn = Math.max(0, Math.min(1, star.turn.at))
  const face = turn > 0.5
  const squeeze = Math.max(0.02, Math.abs(Math.cos(Math.PI * turn)))
  ctx.globalAlpha = seen * Math.max(0, Math.min(1, star.seen.at))
  put(
    ctx,
    face ? sprites.star : sprites.big,
    density,
    star.x.at,
    star.y.at,
    star.w.at * (1 + 0.05 * Math.sin(Math.PI * turn)),
    star.a.at,
    squeeze
  )
}
