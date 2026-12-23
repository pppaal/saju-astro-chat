import { FactList, type Fact } from '@/components/personal/FactList'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { capital, typeset } from '@/lib/report/facts/labels'
import type { TypeFacts } from '@/lib/report/facts/typeFacts'
import styles from './report.module.css'
import { ShareType } from './ShareType'
import { REPORT_WORDS } from './words'

interface TypePartProps {
  locale: SiteLocale
  type: TypeFacts
  name: string
  date: string
}

/** A word joiner after each hyphen: the browser may not break "Big-swinging" in two. */
const unbroken = (name: string) => name.replace(/-/g, '-\u2060')

/** Who this is, in one look: the name of the type, three sentences and what stands behind them. */
export function TypePart({ locale, type, name, date }: TypePartProps) {
  const w = REPORT_WORDS[locale].type
  const { summary, agree, differ } = type
  if (!summary) return null
  const shown = typeset(summary, locale)
  const headline = unbroken(capital(shown.name))
  const facts: Fact[] = [
    { label: w.style, value: shown.subtype },
    { label: w.first, value: capital(shown.outer ?? '') },
    { label: w.strong, value: shown.hashtags.join(', ') },
    { label: w.match, value: capital(shown.partner ?? '') },
    { label: w.agree, value: agree.join(', ') },
    { label: w.differ, value: differ?.name },
  ]
  return (
    <Section title={w.title(headline)}>
      {shown.iljuLine && <p className={styles.lead}>{shown.iljuLine}.</p>}
      <p>
        {shown.oneLiner} {shown.edgeLine}
      </p>
      <div className={styles.after}>
        <FactList items={facts.filter(({ value }) => value)} />
      </div>
      <ShareType
        locale={locale}
        summary={summary}
        shown={{ name: headline, oneLiner: shown.oneLiner, iljuLine: shown.iljuLine }}
        agree={agree}
        name={name}
        date={date}
      />
    </Section>
  )
}
