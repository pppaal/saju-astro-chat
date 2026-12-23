'use client'

// 뒤집어 놓은 78장이 그려지는 캔버스 한 장. 첫 화면부터 다 고를 때까지 이 캔버스가 그대로 남아,
// 덱이 사라졌다 다시 나타나지 않고 이어서 움직인다. 어떤 모양으로 있을지는 화면이 pile 에게 말하고,
// 여기서는 그리기와 "이제 비켜라"만 맡는다. 자리에 놓인 카드는 Stage 가 그린다.

import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { loadInkCard } from '@/lib/tarot/inkDeck/load'
import { drawInk, INK_PRESS_FONT, makeCanvas } from '@/lib/tarot/inkDeck/press'
import type { InkCard } from '@/lib/tarot/inkDeck/types'
import type { TableStep } from '@/lib/tarot/table/machine'
import { inkSerif } from './fonts'
import { bigWidth, looseWidth, starWidth, type Box, type Pile } from './pile'
import { makeSprite, paintPile, type PileSprites } from './pilePaint'
import { placeOf, type Place, type TableSize } from './places'
import type { ScreenProps } from './props'
import styles from './PileCanvas.module.css'

/** 더미가 상 위에 있는 단계. 그 밖에서는 비킨다. */
const PILE_STEPS: readonly TableStep[] = ['ask', 'split', 'askBack', 'mix', 'choose']
const STAR_STEPS: readonly TableStep[] = ['ask', 'split', 'askBack']
/** 첫 화면에 펼쳐 두는 카드: 별. */
const STAR = 'm17'

/** 카드 그림자의 진하기. */
const SHADE = 0.5

/** 눈에 안 보이는 만큼(3배 화면)까지 그리지는 않는다. */
const sharp = () => Math.min(2, window.devicePixelRatio || 1)

/** 찍는 일은 한 장에 0.1초 넘게 걸리기도 한다. 그 사이사이에 화면이 숨을 쉬게 한다. */
const breath = () =>
  new Promise<void>((done) => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => done(), { timeout: 200 })
    } else setTimeout(done, 0)
  })

function picture(card: InkCard, px: number): HTMLCanvasElement {
  const canvas = makeCanvas(px, px / 0.6)
  const ctx = canvas.getContext('2d')
  if (ctx) drawInk(ctx, card, 0, 0, px, { font: inkSerif.style.fontFamily || INK_PRESS_FONT })
  return canvas
}

/** 움직이는 동안에만 돈다. 느린 전화에서는 움직이는 동안 성기게 그리고, 멈추면 다시 또렷하게. */
function runPile(
  ctx: CanvasRenderingContext2D,
  pile: Pile,
  sprites: RefObject<PileSprites | null>,
  size: RefObject<TableSize | null>
): () => void {
  const { canvas } = ctx
  let frame = 0
  let last = 0
  let average = 1 / 60
  let slow = false
  const draw = (now: number) => {
    frame = 0
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60
    if (last) average = average * 0.88 + dt * 0.12
    last = now
    const moving = pile.step(dt)
    if (average > 0.022) slow = true
    const density = moving && slow ? 1 : sharp()
    if (sprites.current && size.current) {
      const width = Math.round(size.current.width * density)
      const height = Math.round(size.current.height * density)
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      paintPile(ctx, pile, sprites.current, density)
    }
    if (moving) frame = requestAnimationFrame(draw)
    else {
      last = 0
      average = 1 / 60
    }
  }
  pile.onWake = () => {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  pile.onWake()
  return () => {
    cancelAnimationFrame(frame)
    pile.onWake = null
  }
}

export function PileCanvas({
  state,
  size,
  calm,
  pile,
}: Pick<ScreenProps, 'state' | 'size' | 'calm' | 'pile'>) {
  const ref = useRef<HTMLCanvasElement>(null)
  const sprites = useRef<PileSprites | null>(null)
  const area = useRef<TableSize | null>(null)
  const { step, picks, seats } = state

  useLayoutEffect(() => {
    pile.calm = calm
  }, [pile, calm])

  useLayoutEffect(() => {
    area.current = size
    pile.onWake?.()
  }, [pile, size])

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    return ctx ? runPile(ctx, pile, sprites, area) : undefined
  }, [pile])

  // 뒷면을 덱 크기로 한 번 찍고, 낱장은 그것을 줄여 쓴다. 덱이 먼저 보이고 펼친 카드가 뒤따른다.
  const big = size ? bigWidth(size) : 0
  const loose = size ? looseWidth(size) : 0
  const backs = useRef<Promise<void> | null>(null)
  useEffect(() => {
    if (!big || !loose || !ref.current?.getContext('2d')) return
    let live = true
    backs.current = (async () => {
      const back = await loadInkCard('back')
      await breath()
      if (!live) return
      const px = Math.round(big * sharp())
      const small = Math.round(loose * sharp())
      const face = back ? picture(back, px) : null
      sprites.current = {
        inner: makeSprite(face, px, 0),
        big: makeSprite(face, px, SHADE),
        loose: makeSprite(face, small, SHADE),
        faint: makeSprite(face, small, SHADE / 5),
        star: sprites.current?.star ?? null,
      }
      pile.ready()
    })()
    return () => {
      live = false
    }
  }, [pile, big, loose])

  const star = size && STAR_STEPS.includes(step) ? starWidth(size) : 0
  useEffect(() => {
    if (!star || !ref.current?.getContext('2d')) return
    let live = true
    void (async () => {
      const [card] = await Promise.all([
        loadInkCard(STAR),
        // 카드 이름도 그림의 일부라 글꼴이 온 다음에 찍는다. 글꼴이 못 와도 그림은 나온다.
        document.fonts?.load(`500 40px ${inkSerif.style.fontFamily}`).catch(() => []),
        backs.current,
      ])
      await breath()
      if (!live || !card || !sprites.current) return
      const px = Math.round(star * sharp())
      if (sprites.current.star?.w === px) return
      sprites.current = { ...sprites.current, star: makeSprite(picture(card, px), px, SHADE) }
      pile.starReady()
    })()
    return () => {
      live = false
    }
  }, [pile, star])

  useLayoutEffect(() => {
    if (step === 'care') pile.vanish()
    else if (!PILE_STEPS.includes(step)) pile.leave()
  }, [pile, step])

  // 자리에 놓인 카드는 더미에서 빠진다. 도로 나온 카드는 앉아 있던 곳에서 더미로 돌아온다.
  const sat = useRef<ReadonlyMap<number, Place>>(new Map())
  useLayoutEffect(() => {
    const before = sat.current
    pile.placed(picks, (id) => before.get(id))
    sat.current = new Map(size ? picks.map((id, i) => [id, placeOf(i, 'seats', seats, size)]) : [])
  }, [pile, picks, seats, size])

  return (
    <canvas
      ref={ref}
      className={styles.pile}
      style={size ? { width: size.width, height: size.height } : undefined}
      aria-hidden="true"
    />
  )
}

/** 화면이 더미에게 내준 자리를 잰다. 글이 길어지거나 화면이 돌아가면 다시 잰다. */
export function usePileBox(
  ref: RefObject<HTMLElement | null>,
  onBox: (box: Box) => void,
  /** 이것이 바뀌면 크기가 그대로여도 다시 알린다. */
  size: TableSize | null
): void {
  const latest = useRef(onBox)
  useLayoutEffect(() => {
    latest.current = onBox
  }, [onBox])
  useLayoutEffect(() => {
    const el = ref.current
    const table = el?.closest('[data-step]')
    if (!el || !table || !size) return
    const read = () => {
      const box = el.getBoundingClientRect()
      const from = table.getBoundingClientRect()
      latest.current({
        x: box.left - from.left,
        y: box.top - from.top,
        width: box.width,
        height: box.height,
      })
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(read)
    watch.observe(el)
    return () => watch.disconnect()
  }, [ref, size])
}
