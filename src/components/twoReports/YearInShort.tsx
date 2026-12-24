import type { SiteLocale } from '@/components/site/links'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { YearKind } from '@/lib/destiny/twoReports/types'
import { Part } from './Part'
import css from './report.module.css'
import { Fold, Why, WhyFold } from './Why'
import { REPORT_WORDS } from './words'

/**
 * What kind of year it is: one sentence, and one line each for love, work and money. In the bought report
 * those lines fold away, because every one of them has its own part there. Under 19 they fold away on the
 * free page, too: its headline is about school already.
 */
export function YearInShort({
  year,
  locale,
  folded,
}: {
  year: InLanguage<YearKind>
  locale: SiteLocale
  folded?: boolean
}) {
  const lines = (
    <dl className={css.days} data-wide="" data-short="">
      {year.lines.map(({ name, text }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  )
  return (
    <Part title={year.headline}>
      {folded ? (
        <Fold title={REPORT_WORDS[locale].yearFold}>
          <Why why={year.why} locale={locale} />
          {lines}
        </Fold>
      ) : (
        <>
          {lines}
          <WhyFold why={year.why} locale={locale} />
        </>
      )}
    </Part>
  )
}
