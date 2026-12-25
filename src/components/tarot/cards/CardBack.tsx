'use client'

import Image from 'next/image'
import { INK_BACK } from '@/lib/tarot/cardPicture'
import styles from './CardFace.module.css'
import { useCardLook } from './CardLook'

export interface CardBackProps {
  /** The file of the deck, from DECK_STYLE_INFO. The ink deck has one back only and shows that. */
  src: string
  /** How wide it is drawn at most, in CSS pixels: the server sends a picture of about that size. */
  width: number
  first?: boolean
}

/** A card that lies face down. It says nothing to a screen reader: the words beside it do. */
export function CardBack({ src, width, first = false }: CardBackProps) {
  const ink = useCardLook() === 'ink'
  return (
    <span
      className={`${styles.card} ${styles.back}`}
      style={{ maxWidth: width }}
      data-look={ink ? 'ink' : undefined}
    >
      <Image
        src={ink ? INK_BACK : src}
        alt=""
        fill
        sizes={`${width}px`}
        priority={first}
        draggable={false}
      />
    </span>
  )
}
