import { PlusMark } from './icons'
import { SmartLink } from './SmartLink'
import styles from './Contents.module.css'

export interface ContentsProps {
  title: string
  items: readonly { id: string; title: string }[]
}

/** What a long text holds, each line a link. Give it to <Article>. Only one of the two forms shows. */
export function Contents({ title, items }: ContentsProps) {
  const list = (
    <ul className={styles.list}>
      {items.map(({ id, title: name }) => (
        <li key={id}>
          <SmartLink href={`#${id}`}>{name}</SmartLink>
        </li>
      ))}
    </ul>
  )
  return (
    <>
      <nav aria-label={title} className={styles.side}>
        {list}
      </nav>
      <nav aria-label={title} className={styles.fold}>
        <details>
          <summary>
            {title}
            <PlusMark />
          </summary>
          {list}
        </details>
      </nav>
    </>
  )
}
