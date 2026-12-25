import { SmartLink } from './SmartLink'
import styles from './PriceList.module.css'
import site from './site.module.css'

export interface PriceListItem {
  label: string
  price: string
  /** Makes the whole row a link. */
  href?: string
}

/** What things cost, like a menu on a table: the thing at the left, its price at the right. */
export function PriceList({ items }: { items: readonly PriceListItem[] }) {
  return (
    <dl className={styles.priceList}>
      {items.map(({ label, price, href }) => (
        <div key={label}>
          <dt>
            {href ? (
              <SmartLink href={href} className={`${site.textLink} ${site.linkAll}`}>
                {label}
              </SmartLink>
            ) : (
              label
            )}
          </dt>
          <dd>{price}</dd>
        </div>
      ))}
    </dl>
  )
}
