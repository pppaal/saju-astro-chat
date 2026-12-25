import type { SiteLocale } from './links'
import styles from './site.module.css'

export interface LoadingProps {
  locale: SiteLocale
  /** Say what is being made when it takes more than a moment: "Drawing your chart". */
  label?: string
  /** One more line under it: how long it takes, when that is more than a few seconds. */
  note?: string
}

/** A pen line that keeps drawing itself, and a word. Shows only after a moment, so quick loads stay calm. */
export function Loading({ locale, label, note }: LoadingProps) {
  return (
    <div role="status" className={styles.loading}>
      <svg width="184" height="22" viewBox="0 0 184 22" fill="none" aria-hidden="true">
        <path d="M4 11c14-9 24 8 38 0s22-7 36 0 24 6 38-1 26-4 40 1 16 4 24 0" />
      </svg>
      <p>{label ?? (locale === 'ko' ? '불러오는 중이에요' : 'Loading')}</p>
      {note && <p>{note}</p>}
    </div>
  )
}
