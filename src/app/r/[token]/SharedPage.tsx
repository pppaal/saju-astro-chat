import type { ReactNode } from 'react'
import { Article } from '@/components/site/Article'
import { ButtonLink } from '@/components/site/Button'
import type { InkArtName } from '@/components/site/InkArt'
import type { SiteLocale } from '@/components/site/links'
import { SitePage } from '@/components/site/SitePage'
import { StepSheet } from '@/components/site/StepSheet'
import { withShareUtm } from '@/lib/share/shareUtm'
import styles from './shared.module.css'
import { SHARED_WORDS, type SharedKind } from './words'

interface SharedPageProps {
  locale: SiteLocale
  kind: SharedKind
  title: string
  /** Where visitors get the same thing about themselves. */
  own: string
  art?: InkArtName
  children: ReactNode
}

/**
 * The page behind every shared link: what this is and whose it is, the result, and one way to your
 * own. The button stands under the title on a phone and beside the result on a wide screen.
 */
export function SharedPage({ locale, kind, title, own, art, children }: SharedPageProps) {
  const words = SHARED_WORDS[locale]
  const { lead, own: step } = words.kinds[kind]
  const button = { href: withShareUtm(own, kind), label: step.button }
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
      <Article
        next={
          <StepSheet
            title={step.title}
            text={step.text}
            button={button}
            note={step.note}
            also={{ href: withShareUtm('/', kind), label: words.what }}
          />
        }
      >
        <div className={styles.result}>{children}</div>
      </Article>
    </SitePage>
  )
}
