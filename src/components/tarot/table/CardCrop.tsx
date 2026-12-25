'use client'

// 리더가 답 속에서 다시 가리킨 카드의 한 부분. 그 자리만 잘라 동그라미와 함께 보여 준다.

import { useEffect, useRef } from 'react'
import { inkIdOf } from '@/lib/tarot/inkDeck/ids'
import { circlePath, findSpot, spotNamedIn } from '@/lib/tarot/inkDeck/spots'
import {
  INK_CARD_HEIGHT,
  INK_CARD_WIDTH,
  type InkCard,
  type InkSpot,
} from '@/lib/tarot/inkDeck/types'
import type { DrawnCard, TableLang } from '@/lib/tarot/table/types'
import styles from './CardCrop.module.css'
import { cardNameOf, useInkCard } from './InkFace'
import { pictureOf, pressAhead, sharpWidth } from './pressed'

/** 잘라 낸 그림의 크기(css px). */
const WIDTH = 138
const HEIGHT = 158
/** 뒤집을 때 이미 찍어 둔 그림을 그대로 쓸 만한 폭. */
const CARD_WIDTH = 270

/** 동그라미 둘레가 넉넉히 들어오되 카드 밖으로는 나가지 않는 네모. [x, y, 폭, 높이] */
export function cropAround([cx, cy, rx, ry]: InkSpot): readonly [number, number, number, number] {
  const shape = WIDTH / HEIGHT
  const w = Math.min(INK_CARD_WIDTH - 24, Math.max(rx * 2.5, ry * 2.5 * shape, 236))
  const h = w / shape
  const inside = (middle: number, size: number, all: number) =>
    Math.max(12, Math.min(all - 12 - size, middle - size / 2))
  return [inside(cx, w, INK_CARD_WIDTH), inside(cy, h, INK_CARD_HEIGHT), w, h]
}

function Crop({ card, spot }: { readonly card: InkCard; readonly spot: InkSpot }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const box = cropAround(spot)
  const [x, y, w, h] = box
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let live = true
    const px = sharpWidth(CARD_WIDTH)
    void pressAhead(card, px, () => live).then(() => {
      if (!live) return
      const picture = pictureOf(card, px)
      const k = picture.width / INK_CARD_WIDTH
      canvas.width = sharpWidth(WIDTH)
      canvas.height = sharpWidth(HEIGHT)
      ctx.drawImage(picture, x * k, y * k, w * k, h * k, 0, 0, canvas.width, canvas.height)
    })
    return () => {
      live = false
    }
  }, [card, x, y, w, h])
  const line = circlePath(spot)
  return (
    <>
      <canvas ref={ref} className={styles.picture} />
      <svg className={styles.pencil} viewBox={box.join(' ')} aria-hidden="true">
        <path className={styles.halo} d={line} pathLength={1} style={{ strokeWidth: w / 12 }} />
        <path d={line} pathLength={1} style={{ strokeWidth: w / 24 }} />
      </svg>
    </>
  )
}

export interface CardCropProps {
  readonly drawn: DrawnCard
  /** 동그라미를 칠 자리 이름. */
  readonly spot: string
  /** 옆에 놓일 글. 여기서 다른 자리를 부르면 그 자리를 보여 준다. */
  readonly said?: string
  readonly lang: TableLang
}

/** 잉크 그림이 없거나 자리를 모르면 아무것도 그리지 않는다. */
export function CardCrop({ drawn: { card, isReversed }, spot, said = '', lang }: CardCropProps) {
  const drawing = useInkCard(inkIdOf(card.id))
  const place = drawing ? findSpot(drawing, spotNamedIn(drawing, said) ?? spot) : null
  if (!drawing || !place) return null
  return (
    <div className={styles.crop} role="img" aria-label={cardNameOf(card, isReversed, lang)}>
      <div className={isReversed ? styles.turned : styles.inside}>
        <Crop card={drawing} spot={place} />
      </div>
    </div>
  )
}
