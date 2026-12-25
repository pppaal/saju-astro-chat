'use client'

// 카드 그림이 찍히는 캔버스 하나. 자리를 옮겨 커지고 작아져도 다시 찍지 않고, 찍어 둔 그림(pressed.ts)을
// 줄여 그린다.

import { useEffect, useLayoutEffect, useRef } from 'react'
import { findSpot } from '@/lib/tarot/inkDeck/spots'
import { INK_CARD_HEIGHT, INK_CARD_WIDTH, type InkCard } from '@/lib/tarot/inkDeck/types'
import { developInk, type Developing } from './develop'
import styles from './InkFace.module.css'
import { isPressed, pictureOf, platesOf, pressAhead, sharpWidth } from './pressed'

/** 카드가 작아지는 동안(Stage.module.css 의 .45초)에는 큰 그림을 그대로 둔다. */
const SHRINK_MS = 500
const FIRST_MS = 1550

export interface InkCanvasProps {
  readonly card: InkCard
  /** 화면에서의 폭(px). 그림의 또렷함을 정한다. */
  readonly width: number
  /** 'blank' = 아직 종이뿐 · 'draw' = 잉크가 번져 나온다 · 없으면 완성된 그림. */
  readonly ink?: 'blank' | 'draw'
  /** 번져 나오기 시작하는 곳. 없으면 카드의 첫 자리. */
  readonly from?: string | null
  readonly drawMs?: number
  /** true 가 되면 번져 나오는 것을 서둘러 끝낸다. */
  readonly hurried?: boolean
  readonly onDrawn?: () => void
}

function startOf(card: InkCard, from: string | null | undefined): readonly [number, number] | null {
  const spot = (from ? findSpot(card, from) : null) ?? Object.values(card.spots)[0]
  return spot ? [spot[0], spot[1]] : null
}

export function InkCanvas(props: InkCanvasProps) {
  const { card, width, ink, hurried } = props
  const ref = useRef<HTMLCanvasElement>(null)
  const shown = useRef(0)
  const developing = useRef<Developing | null>(null)
  // 아래 효과보다 먼저 돌아야 해서 같은 종류(layout)로 둔다.
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
  })

  useLayoutEffect(() => {
    if (ink === 'blank') return
    const px = sharpWidth(width)
    let live = true
    let timer = 0
    const draw = () => {
      const canvas = ref.current
      const ctx = canvas?.getContext('2d')
      if (!live || !canvas || !ctx) {
        if (live && ink === 'draw') latest.current.onDrawn?.()
        return
      }
      const plates = ink === 'draw' ? platesOf(card, px) : null
      canvas.width = plates?.ink.width ?? px
      canvas.height = plates?.ink.height ?? Math.round((px * INK_CARD_HEIGHT) / INK_CARD_WIDTH)
      shown.current = canvas.width
      if (!plates) {
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(pictureOf(card, px), 0, 0, canvas.width, canvas.height)
        return
      }
      developing.current = developInk(ctx, card, plates, {
        ms: latest.current.drawMs ?? FIRST_MS,
        from: startOf(card, latest.current.from),
        onDone: () => latest.current.onDrawn?.(),
      })
      if (latest.current.hurried) developing.current.hurry()
    }
    // 아직 안 찍은 카드는 조금씩 찍고 나서 그린다. 그동안은 빈 종이다.
    if (!isPressed(card, px) && ref.current?.getContext('2d')) {
      void pressAhead(card, px, () => live).then(draw)
    } else if (shown.current > px && !ink) timer = window.setTimeout(draw, SHRINK_MS)
    else draw()
    return () => {
      live = false
      window.clearTimeout(timer)
      developing.current?.stop()
      developing.current = null
    }
  }, [card, width, ink])

  useEffect(() => {
    if (hurried) developing.current?.hurry()
  }, [hurried])

  return <canvas ref={ref} className={styles.fill} aria-hidden="true" />
}
