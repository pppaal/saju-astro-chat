import type { ReactNode } from 'react'
import { InkArt, type InkArtName } from './InkArt'
import { SmartLink } from './SmartLink'
import styles from './site.module.css'

export interface CardProps {
  title: string
  /** Default 'h3'. Use 'h2' when the card stands directly under the page title. */
  as?: 'h2' | 'h3'
  /** Makes the whole card one link. Then don't put other links inside. */
  href?: string
  /** Runs when the link is pressed, before it is followed: a window closes itself here. */
  onClick?: () => void
  art?: InkArtName
  children?: ReactNode
}

/** A sheet of paper on the page, for things that belong together. Put cards in <CardGrid>. */
export function Card({ title, as: Heading = 'h3', href, onClick, art, children }: CardProps) {
  return (
    <div className={href ? `${styles.card} ${styles.cardLink}` : styles.card}>
      {art && <InkArt name={art} height={88} />}
      <Heading className={styles.h3}>
        {href ? (
          <SmartLink href={href} onClick={onClick} className={styles.linkAll}>
            {title}
          </SmartLink>
        ) : (
          title
        )}
      </Heading>
      {children && <div className={styles.cardBody}>{children}</div>}
    </div>
  )
}

/** Cards side by side: as many columns as fit, one on a phone. */
export function CardGrid({ children }: { children: ReactNode }) {
  return <div className={styles.cardGrid}>{children}</div>
}
