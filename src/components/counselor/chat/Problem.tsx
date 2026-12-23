import styles from './chat.module.css'

/** What is still missing in a form, where the browser itself has no words for it. */
export function Problem({ children }: { children: string | null }) {
  if (!children) return null
  return (
    <p role="alert" ref={bringIntoView} className={styles.problem}>
      {children}
    </p>
  )
}

const bringIntoView = (element: HTMLElement | null) =>
  element?.scrollIntoView?.({ block: 'center' })
