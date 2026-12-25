import { InkArt, type InkArtName } from './InkArt'
import looks from './site.module.css'
import styles from './Points.module.css'

export interface Point {
  art: InkArtName
  title: string
  text: string
}

/** Two to four thoughts in their order, each with a small drawing. For "how it works". */
export function Points({ items }: { items: readonly Point[] }) {
  return (
    <ol className={styles.points}>
      {items.map(({ art, title, text }) => (
        <li key={title}>
          <InkArt name={art} height={76} />
          <h3 className={looks.h3}>{title}</h3>
          <p>{text}</p>
        </li>
      ))}
    </ol>
  )
}
