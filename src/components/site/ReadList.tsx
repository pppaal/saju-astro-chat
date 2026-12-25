import type { ReactNode } from 'react'
import { InkArt, type InkArtName } from './InkArt'
import { SmartLink } from './SmartLink'
import styles from './reading.module.css'
import site from './site.module.css'

export interface ReadListItem {
  href: string
  title: string
  /** One small line under the title: "8 min read". */
  facts?: ReactNode
  text?: string
  art?: InkArtName
}

/** Things to read, each with a drawing and a sentence. Two columns on a wide screen. */
export function ReadList({
  items,
  as: Heading = 'h3',
}: {
  items: readonly ReadListItem[]
  /** 'h2' when the list stands directly under the page title. */
  as?: 'h2' | 'h3'
}) {
  return (
    <ul className={styles.readList}>
      {items.map(({ href, title, facts, text, art }) => (
        <li key={href}>
          {art && <InkArt name={art} height={72} />}
          <Heading className={site.h3}>
            <SmartLink href={href} className={site.linkAll}>
              {title}
            </SmartLink>
          </Heading>
          {facts && <p className={styles.facts}>{facts}</p>}
          {text && <p>{text}</p>}
        </li>
      ))}
    </ul>
  )
}
