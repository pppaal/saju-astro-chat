import type { ReactNode } from 'react'
import looks from './site.module.css'
import styles from './PackList.module.css'

export interface PackProps {
  /** For the button's aria-describedby, so that it says which pack it buys. */
  id: string
  name: string
  /** One word in red after the name, for the one row that stands out. */
  mark?: string
  /** The pack that brought somebody here. It gets a frame, and its name (the element with the id) can take the focus. */
  offered?: boolean
  amount: number
  /** What the amount counts: "credits". */
  unit: string
  /** What one of them costs. */
  rate: ReactNode
  price: string
  /** Under the price: "Tax included". */
  priceNote: string
  /** The button. */
  children: ReactNode
}

/** One thing to buy. Put them in a <PackList>. */
export function Pack({
  id,
  name,
  mark,
  offered,
  amount,
  unit,
  rate,
  price,
  priceNote,
  children,
}: PackProps) {
  return (
    <li
      className={[styles.pack, mark && styles.marked, offered && styles.offered]
        .filter(Boolean)
        .join(' ')}
    >
      <div className={styles.name}>
        <h3 id={id} tabIndex={-1} className={looks.h3}>
          {name}
        </h3>
        {mark && <span>{mark}</span>}
      </div>
      <p className={styles.amount}>
        <strong>{amount}</strong> <span>{unit}</span>
      </p>
      <p className={styles.rate}>{rate}</p>
      <div className={styles.price}>
        <p className={looks.h3}>{price}</p>
        <p>{priceNote}</p>
      </div>
      <div className={styles.buy}>{children}</div>
    </li>
  )
}

/** Things to buy, one line each and easy to compare, like the list on a shop counter. */
export function PackList({ children }: { children: ReactNode }) {
  return <ul className={styles.packs}>{children}</ul>
}
