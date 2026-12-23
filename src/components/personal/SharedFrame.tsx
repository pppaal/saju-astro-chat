import type { ReactNode } from 'react'
import { Article } from '@/components/site/Article'
import { ButtonLink } from '@/components/site/Button'
import type { InkArtName } from '@/components/site/InkArt'
import type { SiteLocale } from '@/components/site/links'
import { SitePage } from '@/components/site/SitePage'
import styles from './sharedFrame.module.css'

interface SharedFrameProps {
  locale: SiteLocale
  title: string
  /** What this is, and that it is somebody else's. */
  lead: string
  art?: InkArtName
  /** The way to the same thing about yourself. */
  button: { href: string; label: string }
  /** The sheet with that button once more, and what one gets there. */
  next: ReactNode
  children: ReactNode
}

/**
 * The page behind a shared link: what this is and whose it is, the result, and one way to your own.
 * The button stands under the title on a phone and beside the result on a wide screen.
 */
export function SharedFrame({
  locale,
  title,
  lead,
  art,
  button,
  next,
  children,
}: SharedFrameProps) {
  return (
    <SitePage
      locale={locale}
      title={title}
      lead={lead}
      art={art}
      action={null}
      intro={
        <div className={styles.first}>
          <ButtonLink href={button.href}>{button.label}</ButtonLink>
        </div>
      }
    >
      <Article next={next}>
        <div className={styles.result}>{children}</div>
      </Article>
    </SitePage>
  )
}
