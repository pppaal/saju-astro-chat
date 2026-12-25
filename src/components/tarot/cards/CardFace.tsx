import { cardPicture } from '@/lib/tarot/cardPicture'
import styles from './CardFace.module.css'

export interface CardFaceProps {
  /** Its number in the deck, 0 to 77. Any other number gives an empty sheet. */
  cardId: number
  /** For a screen reader. Empty when the name of the card stands beside it. */
  alt: string
  size?: 'large' | 'small'
  /** Upside down, as it lay on the table. */
  reversed?: boolean
  /** For the one picture in the first screen. Others load when they come near. */
  first?: boolean
}

/** One tarot card. Which picture it has is decided in src/lib/tarot/cardPicture.ts. */
export function CardFace({
  cardId,
  alt,
  size = 'small',
  reversed = false,
  first = false,
}: CardFaceProps) {
  const picture = cardPicture(cardId, size)
  if (!picture) {
    return (
      <span
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        className={`${styles.card} ${styles.empty}`}
      />
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small file made in the right size
    <img
      src={picture.src}
      width={picture.width}
      height={picture.height}
      alt={alt}
      loading={first ? 'eager' : 'lazy'}
      fetchPriority={first ? 'high' : 'auto'}
      decoding="async"
      draggable={false}
      className={reversed ? `${styles.card} ${styles.turned}` : styles.card}
    />
  )
}
