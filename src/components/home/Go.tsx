import { ArrowMark } from '@/components/site/icons'
import styles from './home.module.css'

/** Words with an arrow right behind them. The arrow never stands alone on a line of its own. */
export function Go({ children }: { children: string }) {
  const cut = children.lastIndexOf(' ') + 1
  return (
    <>
      {children.slice(0, cut)}
      <span className={styles.arrow}>
        {children.slice(cut)}
        <ArrowMark />
      </span>
    </>
  )
}
