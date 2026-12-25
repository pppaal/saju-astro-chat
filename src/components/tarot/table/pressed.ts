// src/components/tarot/table/pressed.ts
//
// 한 번 찍은 카드를 기억해 둔다. 한 장을 찍는 데 느린 전화에서는 0.2~0.6초가 걸린다. 같은 카드가
// 자리 · 뒤집기 · 답 위의 줄 · 공유 그림에 다시 나올 때마다 찍으면 움직임이 끊긴다.
// 처음 찍을 때도 화면이 멈추지 않게 조금씩 나눠 찍는다(pressAhead).

import { runThrough, type Steps } from '@/lib/tarot/inkDeck/ops'
import { drawPlates, makeCanvas, pressSteps, type InkPlates } from '@/lib/tarot/inkDeck/press'
import { INK_CARD_HEIGHT, INK_CARD_WIDTH, type InkCard } from '@/lib/tarot/inkDeck/types'
import { PRINT_SERIF } from './fonts'

/** 화면 폭(px)에 맞는 그림 폭. 3배 화면에서도 2배까지만 — 그 이상은 눈에 안 보이고 무겁다. */
export function sharpWidth(cssWidth: number): number {
  const dense = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
  return Math.max(1, Math.round(cssWidth * Math.min(dense, 2)))
}

class Kept<T extends { readonly px: number }> {
  private readonly items = new Map<string, T>()
  constructor(private readonly most: number) {}

  /** 이 폭에 쓸 만큼 큰 것. */
  find(card: InkCard, px: number): T | undefined {
    const hit = this.items.get(card.id)
    return hit && bigEnough(hit, px) ? hit : undefined
  }

  /** 있으면 그것을, 없으면 지금 만든다. */
  get(card: InkCard, px: number, make: () => T): T {
    const item = this.find(card, px) ?? make()
    this.items.delete(card.id)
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

const bigEnough = (made: { readonly px: number }, px: number) => made.px >= px * 0.98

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

/** 찍다 만 카드. 다 찍기 전에 필요해지면 남은 것만 마저 찍는다. */
interface Job {
  readonly px: number
  readonly steps: Steps<InkPlates>
}
const started = new Map<string, Job>()

function jobFor(card: InkCard, px: number): Job {
  const going = started.get(card.id)
  if (going && bigEnough(going, px)) return going
  const steps = pressSteps(card, { scale: px / INK_CARD_WIDTH, font: PRINT_SERIF })
  const job = { px, steps }
  started.set(card.id, job)
  return job
}

export const platesOf = (card: InkCard, px: number): KeptPlates =>
  plates.get(card, px, () => {
    const job = jobFor(card, px)
    started.delete(card.id)
    return { px: job.px, ...runThrough(job.steps) }
  })

/** 종이 위에 두 판을 얹은 완성 그림. 폭은 px 보다 클 수 있으니 줄여 그린다. */
export function pictureOf(card: InkCard, px: number): HTMLCanvasElement {
  return pictures.get(card, px, () => {
    const canvas = makeCanvas(px, (px * INK_CARD_HEIGHT) / INK_CARD_WIDTH)
    const ctx = canvas.getContext('2d')
    if (ctx) drawPlates(ctx, platesOf(card, px), 0, 0, canvas.width)
    return { px, canvas }
  }).canvas
}

/** 지금 그려도 화면이 멈추지 않는가. */
export const isPressed = (card: InkCard, px: number): boolean =>
  !!(plates.find(card, px) ?? pictures.find(card, px))

/** 한 번에 이만큼만 찍고 화면에 자리를 내준다. */
const SLICE_MS = 8

async function pressBySlices(card: InkCard, px: number, wanted: () => boolean): Promise<void> {
  await waitForPrintFont()
  while (wanted() && !isPressed(card, px)) {
    const { px: size, steps } = jobFor(card, px)
    const until = performance.now() + SLICE_MS
    let step = steps.next()
    while (!step.done && performance.now() < until) step = steps.next()
    if (step.done) {
      const made = { px: size, ...step.value }
      started.delete(card.id)
      plates.get(card, px, () => made)
    } else {
      await new Promise((next) => requestAnimationFrame(next))
    }
  }
}

let queue: Promise<void> = Promise.resolve()

/**
 * 화면이 멈칫하지 않게 조금씩 찍어 둔다. 여러 장이면 차례대로 찍고, 이미 찍어 둔 카드면 바로 끝난다.
 * wanted 가 false 를 돌려주면 그만둔다. 못 찍는 기기에서도 약속은 지켜진다 — 그때는 그림이 없을 뿐이다.
 */
export function pressAhead(card: InkCard, px: number, wanted: () => boolean): Promise<void> {
  queue = queue.then(() => pressBySlices(card, px, wanted)).catch(() => undefined)
  return queue
}

let fontJob: Promise<void> | null = null

/** 카드 이름과 숫자도 그림의 일부라 글꼴이 온 다음에 찍는다. 글꼴이 못 와도 그림은 나온다. */
export function waitForPrintFont(): Promise<void> {
  fontJob ??= Promise.resolve(document.fonts?.load(`500 40px ${PRINT_SERIF}`)).then(
    () => undefined,
    () => undefined
  )
  return fontJob
}
