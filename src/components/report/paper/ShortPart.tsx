import { FactList, type Fact } from '@/components/personal/FactList'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { capital, elementName, typeset } from '@/lib/report/facts/labels'
import { remedyOf, type SajuFacts } from '@/lib/report/facts/sajuFacts'
import { TONES, type Tone } from '@/lib/report/facts/themeFacts'
import type { TypeFacts } from '@/lib/report/facts/typeFacts'
import styles from './report.module.css'
import { ToneMark } from './ToneMark'
import { REPORT_WORDS } from './words'

interface ShortPartProps {
  locale: SiteLocale
  verdict: string
  tally: readonly { tone: Tone; count: number }[]
  type: TypeFacts
  saju: SajuFacts
  /** No birth time: the planets that could stand in either of two signs. */
  noTime: readonly string[] | null
}

/** The whole report in a few lines: what it adds up to, what to watch for, what helps most. */
export function ShortPart({ locale, verdict, tally, type, saju, noTime }: ShortPartProps) {
  const { short: w, noTime: missing } = REPORT_WORDS[locale]
  const { needs, structure } = saju
  const remedy = typeset(remedyOf(needs.first, locale), locale)
  const facts: Fact[] = [
    { label: w.watch, value: type.watch.join(', ') },
    { label: w.need, value: needs.first && elementName(needs.first, locale) },
    { label: w.color, value: capital(remedy?.color ?? '') },
    { label: w.direction, value: remedy?.direction },
    { label: w.activity, value: capital(remedy?.activity ?? '') },
  ]
  return (
    <Section title={w.title}>
      {verdict && <p>{verdict}</p>}
      {type.summary && structure && <p>{w.layers(type.summary.name, structure.tagline)}</p>}
      {tally.length > 0 && (
        <>
          <p>{w.tally(tally.reduce((sum, { count }) => sum + count, 0))}</p>
          <ul className={styles.tally}>
            {tally.map(({ tone, count }) => (
              <li key={tone}>
                <ToneMark tone={tone} />
                <b>{count}</b> {TONES[tone][locale]}
              </li>
            ))}
          </ul>
        </>
      )}
      <FactList items={facts.filter(({ value }) => value)} />
      {noTime && (
        <div className={styles.hint}>
          <p className={styles.names}>{missing.title}</p>
          <p>{missing.text}</p>
          {noTime.length > 0 && <p>{missing.twoSigns(noTime.join(', '))}</p>}
        </div>
      )}
    </Section>
  )
}
