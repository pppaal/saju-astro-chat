import type { ReactNode } from 'react'
import { SharedFrame } from '@/components/personal/SharedFrame'
import type { InkArtName } from '@/components/site/InkArt'
import type { SiteLocale } from '@/components/site/links'
import { StepSheet } from '@/components/site/StepSheet'
import { withShareUtm } from '@/lib/share/shareUtm'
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

/** The page of one kind of link: its words, and links that say where the visitor came from. */
export function SharedPage({ locale, kind, title, own, art, children }: SharedPageProps) {
  const words = SHARED_WORDS[locale]
  const { lead, own: step } = words.kinds[kind]
  const button = { href: withShareUtm(own, kind), label: step.button }
  return (
    <SharedFrame
      locale={locale}
      title={title}
      lead={lead}
      art={art}
      button={button}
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
      {children}
    </SharedFrame>
  )
}
