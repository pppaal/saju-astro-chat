import type { ReactNode } from 'react'
import { preloadSiteFonts, siteFonts } from './fonts'
import { InkArt, type InkArtName } from './InkArt'
import type { SiteLocale } from './links'
import { SiteFooter } from './SiteFooter'
import { SiteHeader, type SiteAction } from './SiteHeader'
import { SiteMain } from './SiteMain'
import { Toasts } from './Toast'
import styles from './site.module.css'

export interface SitePageProps {
  locale: SiteLocale
  /** The h1. Leave out only when the content brings one, like a full-page Notice. */
  title?: string
  /** One or two sentences under the h1. */
  lead?: string
  /** A drawing beside the title on a wide screen, above it on a phone. Two of them face each other. */
  art?: InkArtName | readonly [InkArtName, InkArtName]
  /** What stands right under the lead: usually the one main button. */
  intro?: ReactNode
  /**
   * 'text' (42rem) for reading, 'wide' (66rem) for cards and rows. Default 'wide'. Same left edge.
   * 'full': header and content reach both edges of the window, and the content brings its own margins.
   * For the main screen.
   */
  width?: 'text' | 'wide' | 'full'
  /** The action in the header. Leave out for "Try it free", null for none. */
  action?: SiteAction | null
  children?: ReactNode
}

/** "pay-as-you-go" goes to the next line as one word. */
const wholeWords = (title: string) =>
  title.split(/(\S+-\S+)/).map((part, i) => (i % 2 ? <span key={i}>{part}</span> : part))

/** From this many letters on, a title is set a step smaller. */
const LONG_TITLE: Record<SiteLocale, number> = { en: 40, ko: 20 }

const MAIN: Record<NonNullable<SitePageProps['width']>, string> = {
  text: `${styles.main} ${styles.mainText}`,
  wide: styles.main,
  full: styles.mainFull,
}

/** A whole page: header, main, footer on paper. Use it once per screen, in page, loading and error files. */
export function SitePage({
  locale,
  title,
  lead,
  art,
  intro,
  width = 'wide',
  action,
  children,
}: SitePageProps) {
  preloadSiteFonts()
  return (
    <div
      data-paper=""
      data-full={width === 'full' ? '' : undefined}
      className={`${siteFonts} ${styles.ground} ${styles.page}`}
    >
      <SiteHeader locale={locale} action={action} />
      <SiteMain className={MAIN[width]}>
        {title && (
          <div className={styles.top}>
            <div>
              <h1
                className={
                  title.length > LONG_TITLE[locale] ? `${styles.h1} ${styles.h1Long}` : styles.h1
                }
              >
                {wholeWords(title)}
              </h1>
              {lead && <p className={styles.lead}>{lead}</p>}
              {intro && <div className={styles.intro}>{intro}</div>}
            </div>
            {typeof art === 'string' ? (
              <InkArt name={art} height={260} first />
            ) : (
              art && (
                <div className={styles.topPair}>
                  <InkArt name={art[0]} height={160} first />
                  <InkArt name={art[1]} height={160} first />
                </div>
              )
            )}
          </div>
        )}
        {children}
      </SiteMain>
      <SiteFooter locale={locale} />
      <Toasts locale={locale} />
    </div>
  )
}
