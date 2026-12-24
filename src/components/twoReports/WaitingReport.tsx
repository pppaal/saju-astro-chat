import { Loading } from '@/components/site/Loading'
import type { SiteLocale } from '@/components/site/links'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { WaitingTop } from '@/lib/destiny/twoReports/waitingTop'
import { Drawing } from './Drawing'
import css from './report.module.css'
import { WARM } from './warm'
import { REPORT_WORDS } from './words'

/** While the AI writes: what is known already, and how long it takes. The page looks again by itself. */
export function WaitingReport({
  top,
  locale,
}: {
  /** Null: only the words. */
  top: InLanguage<WaitingTop> | null
  locale: SiteLocale
}) {
  const w = REPORT_WORDS[locale].waiting
  return (
    <div className={css.report} style={WARM}>
      <div className={css.top} data-low={top ? '' : undefined}>
        {top && <Drawing art={top.art} />}
        <div className={css.opening}>
          {top && <p className={css.label}>{top.label}</p>}
          <h1>{top?.headline ?? w.label}</h1>
          <Loading locale={locale} label={w.line} />
          <p className={css.reason}>{w.safe}</p>
        </div>
      </div>
    </div>
  )
}
