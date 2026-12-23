// src/components/tarot/table/pressed.ts
//
// 한 번 찍은 카드를 기억해 둔다. 한 장을 찍는 데 느린 전화에서는 0.2~0.5초가 걸린다. 같은 카드가
// 자리 · 뒤집기 · 답 위의 줄 · 공유 그림에 다시 나올 때마다 찍으면 움직임이 끊긴다.

import {
  drawPlates,
  INK_PRESS_FONT,
  makeCanvas,
  pressInk,
  type InkPlates,
} from '@/lib/tarot/inkDeck/press'
import { INK_CARD_HEIGHT, INK_CARD_WIDTH, type InkCard } from '@/lib/tarot/inkDeck/types'
import { inkSerif } from './fonts'

const family = () => inkSerif.style.fontFamily || INK_PRESS_FONT

/** 화면 폭(px)에 맞는 그림 폭. 3배 화면에서도 2배까지만 — 그 이상은 눈에 안 보이고 무겁다. */
export function sharpWidth(cssWidth: number): number {
  const dense = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
  return Math.max(1, Math.round(cssWidth * Math.min(dense, 2)))
}

class Kept<T extends { readonly px: number }> {
  private readonly items = new Map<string, T>()
  constructor(private readonly most: number) {}

  /** 충분히 큰 것이 있으면 그것을, 없으면 지금 만든다. */
  get(card: InkCard, px: number, make: () => T): T {
    const hit = this.items.get(card.id)
    this.items.delete(card.id)
    const item = hit && hit.px >= px * 0.98 ? hit : make()
    this.items.set(card.id, item)
    if (this.items.size > this.most) {
      for (const oldest of this.items.keys()) {
        this.items.delete(oldest)
        break
      }
    }
    return item
  }
}

interface KeptPlates extends InkPlates {
  readonly px: number
}
interface KeptPicture {
  readonly px: number
  readonly canvas: HTMLCanvasElement
}

/** 두 판은 잉크가 번져 나오는 동안에만 따로 필요하다. */
const plates = new Kept<KeptPlates>(2)
/** 일곱 장과 뒷면. */
const pictures = new Kept<KeptPicture>(9)

export const platesOf = (card: InkCard, px: number): KeptPlates =>
  plates.get(card, px, () => ({
    px,
    ...pressInk(card, { scale: px / INK_CARD_WIDTH, font: family() }),
  }))

/** 종이 위에 두 판을 얹은 완성 그림. 폭은 px 보다 클 수 있으니 줄여 그린다. */
export function pictureOf(card: InkCard, px: number): HTMLCanvasElement {
  return pictures.get(card, px, () => {
    const canvas = makeCanvas(px, (px * INK_CARD_HEIGHT) / INK_CARD_WIDTH)
    const ctx = canvas.getContext('2d')
    if (ctx) drawPlates(ctx, platesOf(card, px), 0, 0, canvas.width)
    return { px, canvas }
  }).canvas
}

let fontIsHere = false
let fontJob: Promise<void> | null = null

/** 카드 이름과 숫자도 그림의 일부라 글꼴이 온 다음에 찍는다. 글꼴이 못 와도 그림은 나온다. */
export const printFontReady = (): boolean => fontIsHere

export function waitForPrintFont(): Promise<void> {
  fontJob ??= Promise.resolve(document.fonts?.load(`500 40px ${family()}`)).then(
    () => {
      fontIsHere = true
    },
    () => {
      fontIsHere = true
    }
  )
  return fontJob
}
