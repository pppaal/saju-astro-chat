import type { SiteLocale } from '@/components/site/links'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { YearKind } from '@/lib/destiny/twoReports/types'
import { Part } from './Part'
import css from './report.module.css'
import { WhyFold } from './Why'

/** What kind of year it is: one sentence, and one line each for love, work and money. */
export function YearInShort({ year, locale }: { year: InLanguage<YearKind>; locale: SiteLocale }) {
  return (
    <Part title={year.headline}>
      <dl className={css.days} data-wide="">
        {year.lines.map(({ name, text }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <WhyFold why={year.why} locale={locale} />
    </Part>
  )
}
