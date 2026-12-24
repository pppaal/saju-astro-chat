import type { SiteLocale } from '@/components/site/links'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { ReportPart, SurePart } from '@/lib/destiny/twoReports/types'
import { Part, Say } from './Part'
import css from './report.module.css'
import { Fold, WhyFold } from './Why'

/** "What helps: Offer a day …": the words before the colon are the name of the line. */
function Line({ children }: { children: string }) {
  const [, name, rest] = /^([^:“”"]{2,24}:) (.+)$/s.exec(children) ?? []
  return (
    <p>
      {name ? (
        <>
          <strong>{name}</strong> {rest}
        </>
      ) : (
        children
      )}
    </p>
  )
}

/** The person, work, you, the hard stretch, someone from before: the same form for all. */
export function ReportParts({
  parts,
  locale,
}: {
  parts: readonly InLanguage<ReportPart>[]
  locale: SiteLocale
}) {
  return parts.map(({ id, label, headline, art, lines, facts, say, question, why }) => (
    <Part key={id} label={label} title={headline} art={art}>
      {lines.map((line) => (
        <Line key={line}>{line}</Line>
      ))}
      {facts.length > 0 && (
        <dl className={css.days} data-wide="">
          {facts.map(({ name, text }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      )}
      {say && <Say>{say}</Say>}
      {question && <p className={css.question}>{question}</p>}
      {why && <WhyFold why={why} locale={locale} />}
    </Part>
  ))
}

/** One fold for all doubts, so that the text itself needs none. */
export function HowSure({ sure }: { sure: InLanguage<SurePart> }) {
  return (
    <section className={css.part} data-near="">
      <Fold title={sure.title}>
        {sure.groups.map(({ title, items }) => (
          <div key={title} className={css.whyRow}>
            <h3>{title}</h3>
            <ul>
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
        <p className={css.reason}>{sure.last}</p>
      </Fold>
    </section>
  )
}
