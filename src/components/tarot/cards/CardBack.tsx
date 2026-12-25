import Image from 'next/image'
import styles from './CardFace.module.css'

export interface CardBackProps {
  /** The file of the deck, from DECK_STYLE_INFO. */
  src: string
  /** How wide it is drawn at most, in CSS pixels: the server sends a picture of about that size. */
  width: number
  first?: boolean
}

/** A card that lies face down. It says nothing to a screen reader: the words beside it do. */
export function CardBack({ src, width, first = false }: CardBackProps) {
  return (
    <span className={`${styles.card} ${styles.back}`} style={{ maxWidth: width }}>
      <Image src={src} alt="" fill sizes={`${width}px`} priority={first} draggable={false} />
    </span>
  )
}
