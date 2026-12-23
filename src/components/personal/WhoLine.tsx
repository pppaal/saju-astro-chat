import Link from 'next/link'
import { editHref } from '@/components/birth/paper/birthQuery'
import { Facts } from '@/components/site/Article'
import { buttonLook } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { birthDay, clock } from './birthWords'
import styles from './whoLine.module.css'

const WORDS = {
  en: { born: (when: string) => `Born ${when}`, change: 'Change the birthday' },
  ko: { born: (when: string) => `${when}생`, change: '생년월일 바꾸기' },
} as const

export interface WhoLineProps {
  locale: SiteLocale
  /** The page this stands on, and what its address says about the person. */
  base: string
  query: string
  name?: string
  date: string
  /** Leave out when nobody knows it. */
  time?: string
  place?: string
}

/** Whose reading this is, right under the title, and the way to correct the birthday. */
export function WhoLine({ locale, base, query, name, date, time, place }: WhoLineProps) {
  const w = WORDS[locale]
  const when = [birthDay(date, locale), time && clock(time, locale)]
  const born = w.born(when.filter(Boolean).join(locale === 'ko' ? ' ' : ', '))
  return (
    <div className={styles.who}>
      <Facts items={[name, born, place].filter(Boolean)} />
      <div className={styles.change}>
        {/* No prefetch: the address holds a birthday. */}
        <Link
          href={editHref(base, query)}
          prefetch={false}
          className={buttonLook({ kind: 'quiet', compact: true })}
        >
          {w.change}
        </Link>
      </div>
    </div>
  )
}
