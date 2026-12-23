'use client'

// 카드 한 장의 앞면. 잉크 그림이 있으면 그것을, 아직 없으면 지금 쓰는 그림을 보여 준다.
// 크기는 부모가 정한다(폭을 주면 3:5 로 채운다). 뒤집힌 카드는 그림도 동그라미도 함께 돈다.

import { useEffect, useRef, useState } from 'react'
import { inkIdOf } from '@/lib/tarot/inkDeck/ids'
import { loadInkCard } from '@/lib/tarot/inkDeck/load'
import { drawInk, INK_PRESS_FONT } from '@/lib/tarot/inkDeck/press'
import { circlePath, findSpot } from '@/lib/tarot/inkDeck/spots'
import {
  INK_CARD_HEIGHT,
  INK_CARD_WIDTH,
  type InkCard,
  type InkCardId,
} from '@/lib/tarot/inkDeck/types'
import type { TableLang } from '@/lib/tarot/table/types'
import { getCardPosterPath, type Card } from '@/lib/tarot/tarot.types'
import { inkSerif } from './fonts'
import styles from './InkFace.module.css'

/** undefined = 아직 모름 · null = 아직 안 그린 카드 */
export function useInkCard(id: InkCardId | null): InkCard | null | undefined {
  const [found, setFound] = useState<{ id: InkCardId; card: InkCard | null } | null>(null)
  useEffect(() => {
    if (!id) return
    let live = true
    void loadInkCard(id).then((card) => {
      if (live) setFound({ id, card })
    })
    return () => {
      live = false
    }
  }, [id])
  if (!id) return null
  return found?.id === id ? found.card : undefined
}

function InkCanvas({ card, width }: { card: InkCard; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let live = true
    const family = inkSerif.style.fontFamily
    const draw = () => {
      const canvas = ref.current
      const ctx = canvas?.getContext('2d')
      if (!live || !canvas || !ctx) return
      const w = Math.round(width * Math.min(window.devicePixelRatio || 1, 2))
      canvas.width = w
      canvas.height = Math.round((w * INK_CARD_HEIGHT) / INK_CARD_WIDTH)
      drawInk(ctx, card, 0, 0, w, { font: family || INK_PRESS_FONT })
    }
    // 카드 이름과 숫자도 그림의 일부라 글꼴이 온 다음에 찍는다. 글꼴이 못 와도 그림은 나온다.
    const font = document.fonts?.load(`500 40px ${family}`) ?? Promise.resolve([])
    font.then(draw, draw)
    return () => {
      live = false
    }
  }, [card, width])
  return <canvas ref={ref} className={styles.fill} aria-hidden="true" />
}

export function InkBack({ width }: { width: number }) {
  const back = useInkCard('back')
  return <div className={styles.face}>{back && <InkCanvas card={back} width={width} />}</div>
}

export interface InkFaceProps {
  readonly card: Card
  readonly isReversed: boolean
  /** 화면에서의 폭(px). 그림의 또렷함을 정한다. */
  readonly width: number
  readonly lang: TableLang
  /** 빨간 동그라미를 칠 자리 이름. 목록에 없으면 아무것도 그리지 않는다. */
  readonly spot?: string | null
}

export function InkFace({ card, isReversed, width, lang, spot }: InkFaceProps) {
  const ink = useInkCard(inkIdOf(card.id))
  const reversed = isReversed ? (lang === 'ko' ? ' (역방향)' : ', reversed') : ''
  const name = (lang === 'ko' ? card.nameKo : card.name) + reversed
  const label = ink ? `${name}. ${ink.alt[lang]}` : name
  const circle = ink && spot ? findSpot(ink, spot) : null
  const line = circle ? circlePath(circle) : ''
  return (
    <div className={styles.face} role="img" aria-label={label}>
      <div className={isReversed ? styles.reversed : styles.fill}>
        {ink && <InkCanvas card={ink} width={width} />}
        {ink === null && (
          // eslint-disable-next-line @next/next/no-img-element -- 이미 줄여 둔 한 장짜리 그림
          <img className={styles.fill} src={getCardPosterPath(card.id)} alt="" />
        )}
        {circle && (
          <svg
            className={styles.pencil}
            viewBox={`0 0 ${INK_CARD_WIDTH} ${INK_CARD_HEIGHT}`}
            aria-hidden="true"
          >
            <path className={styles.halo} d={line} />
            <path d={line} />
          </svg>
        )}
      </div>
    </div>
  )
}
