import type { ReactNode } from 'react'
import type { SiteLocale } from '@/components/site/links'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { Why as WhyPair } from '@/lib/destiny/twoReports/types'
import css from './report.module.css'
import { REPORT_WORDS } from './words'

type WhyText = InLanguage<WhyPair>

/** Folds open. The browser's own <details>: no script, and find-in-page works. */
export function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={css.fold}>
      <summary>
        <span>{title}</span>
      </summary>
      {children}
    </details>
  )
}

/** The reason in everyday words. Its technical name is one tap away. */
export function Why({ why, locale }: { why: WhyText; locale: SiteLocale }) {
  return (
    <div className={css.why}>
      <p>{why.plain}</p>
      {why.exact !== why.plain && (
        <Fold title={REPORT_WORDS[locale].exact}>
          <p>{why.exact}</p>
        </Fold>
      )}
    </div>
  )
}

/** A reason that waits behind a tap itself. */
export function WhyFold({ why, locale }: { why: WhyText; locale: SiteLocale }) {
  return (
    <Fold title={REPORT_WORDS[locale].whyFold}>
      <Why why={why} locale={locale} />
    </Fold>
  )
}
