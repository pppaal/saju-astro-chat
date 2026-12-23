'use client'

// 카드 한 장의 앞면. 잉크 그림이 있으면 그것을, 아직 없으면 지금 쓰는 그림을 보여 준다.
// 크기는 부모가 정한다(폭을 주면 3:5 로 채운다). 뒤집힌 카드는 그림도 동그라미도 함께 돈다.

import { useEffect, useState } from 'react'
import { inkIdOf } from '@/lib/tarot/inkDeck/ids'
import { loadInkCard } from '@/lib/tarot/inkDeck/load'
import { circlePath, findSpot } from '@/lib/tarot/inkDeck/spots'
import {
  INK_CARD_HEIGHT,
  INK_CARD_WIDTH,
  type InkCard,
  type InkCardId,
} from '@/lib/tarot/inkDeck/types'
import type { FaceCard, TableLang } from '@/lib/tarot/table/types'
import { getCardPosterPath } from '@/lib/tarot/tarot.types'
import { InkCanvas, type InkCanvasProps } from './InkCanvas'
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

export function InkBack({ width }: { width: number }) {
  const back = useInkCard('back')
  return <div className={styles.face}>{back && <InkCanvas card={back} width={width} />}</div>
}

/** 화면에 쓰는 카드 이름. 뒤집힌 카드는 그렇다고 적는다. */
export function cardNameOf(
  card: Pick<FaceCard['card'], 'name' | 'nameKo'>,
  isReversed: boolean,
  lang: TableLang
): string {
  if (lang === 'ko') return isReversed ? `${card.nameKo} (역방향)` : card.nameKo
  return isReversed ? `${card.name}, reversed` : card.name
}

export interface InkFaceProps extends Omit<InkCanvasProps, 'card'>, FaceCard {
  readonly lang: TableLang
  /** 빨간 동그라미를 칠 자리 이름. 목록에 없으면 아무것도 그리지 않는다. */
  readonly spot?: string | null
}

/** 잉크 그림이 아직 없는 카드. 번져 나오는 대신 그냥 나타난다. */
function OldPicture({ card, ink, onDrawn }: Pick<InkFaceProps, 'card' | 'ink' | 'onDrawn'>) {
  useEffect(() => {
    if (ink === 'draw') onDrawn?.()
  }, [ink, onDrawn])
  if (ink === 'blank') return null
  // eslint-disable-next-line @next/next/no-img-element -- 이미 줄여 둔 한 장짜리 그림
  return <img className={styles.fill} src={getCardPosterPath(card.id)} alt="" />
}

export function InkFace({ card, isReversed, lang, spot, ...canvas }: InkFaceProps) {
  const drawing = useInkCard(inkIdOf(card.id))
  const name = cardNameOf(card, isReversed, lang)
  const circle = drawing && spot ? findSpot(drawing, spot) : null
  const line = circle ? circlePath(circle) : ''
  return (
    <div
      className={styles.face}
      role="img"
      aria-label={drawing ? `${name}. ${drawing.alt[lang]}` : name}
    >
      <div className={isReversed ? styles.reversed : styles.fill}>
        {drawing && <InkCanvas {...canvas} card={drawing} />}
        {drawing === null && <OldPicture card={card} ink={canvas.ink} onDrawn={canvas.onDrawn} />}
        {circle && (
          <svg
            key={spot}
            className={styles.pencil}
            viewBox={`0 0 ${INK_CARD_WIDTH} ${INK_CARD_HEIGHT}`}
            aria-hidden="true"
          >
            <path className={styles.halo} d={line} pathLength={1} />
            <path d={line} pathLength={1} />
          </svg>
        )}
      </div>
    </div>
  )
}
