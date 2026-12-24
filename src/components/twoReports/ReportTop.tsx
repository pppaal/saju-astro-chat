import type { ReactNode, Ref } from 'react'
import type { SiteLocale } from '@/components/site/links'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { ReportTop as TopData, YearFree } from '@/lib/destiny/twoReports/types'
import { Drawing } from './Drawing'
import css from './report.module.css'
import { REPORT_WORDS } from './words'
import { Fold } from './Why'

export interface ReportTopProps {
  top: InLanguage<Pick<TopData & YearFree, 'label' | 'headline' | 'sentence' | 'why' | 'art'>> & {
    /** Only the bought report has it. */
    also?: string | null
  }
  locale: SiteLocale
  /** Why there is no face in the drawing. */
  artNote?: string | null
  /** The one main button. */
  button?: ReactNode
  /** Under the button. */
  promise: string
  /** For the focus after a switch of versions. */
  headlineRef?: Ref<HTMLHeadingElement>
}

/** From this many letters on the headline is set a step smaller. */
const LONG: Record<SiteLocale, number> = { en: 46, ko: 26 }

/** Screen 1: who, one sentence, why, one button. The free page and the paid report open with it. */
export function ReportTop({ top, locale, artNote, button, promise, headlineRef }: ReportTopProps) {
  const w = REPORT_WORDS[locale]
  return (
    <div className={css.top} data-more={top.also ? '' : undefined}>
      <Drawing art={top.art} />
      <div className={css.opening}>
        <p className={css.label}>{top.label}</p>
        <h1
          ref={headlineRef}
          tabIndex={-1}
          data-long={top.headline.length > LONG[locale] || undefined}
        >
          {top.headline}
        </h1>
        <p className={css.lead}>{top.sentence}</p>
        {top.also && <p className={css.also}>{top.also}</p>}
        <p className={css.reason}>
          <strong>{w.why}</strong> {top.why.plain}
        </p>
        {button && (
          <div className={css.mainButton} data-print-hide="">
            {button}
          </div>
        )}
        <p className={css.promise}>{promise}</p>
        {artNote && <p className={css.reason}>{artNote}</p>}
        {top.why.exact !== top.why.plain && (
          <Fold title={w.exact}>
            <p className={css.reason}>{top.why.exact}</p>
          </Fold>
        )}
      </div>
    </div>
  )
}
