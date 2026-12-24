import type { ReactNode, Ref } from 'react'
import type { SiteLocale } from '@/components/site/links'
import type { AiPart } from '@/lib/destiny/twoReports/ai/types'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { TopArt, YearVersion } from '@/lib/destiny/twoReports/types'
import { spokenApart, type AiText } from './aiText'
import { Drawing } from './Drawing'
import { MonthLine, MonthPath } from './MonthPath'
import { Part, Say } from './Part'
import css from './report.module.css'
import { LONG_HEADLINE } from './ReportTop'
import { REPORT_WORDS } from './words'

/** Plain paragraphs. What the reader can say out loud stands on a sheet of its own. */
function Paragraphs({ of }: { of: readonly string[] }) {
  return of.flatMap((paragraph, at) =>
    spokenApart(paragraph).map(({ spoken, text }, piece) => {
      const key = `${at}.${piece}`
      return spoken ? <Say key={key}>{text}</Say> : <p key={key}>{text}</p>
    })
  )
}

/** The headings are free, so nothing here may look for "Love" or "Work" among them. */
const Parts = ({ parts }: { parts: readonly AiPart[] }) =>
  parts.map(({ heading, paragraphs }, at) => (
    <Part key={at} title={heading}>
      <Paragraphs of={paragraphs} />
    </Part>
  ))

/** The letter and the pen: it stands for no part, so it can lie between any two. */
const deskOf = ({
  parts,
}: InLanguage<Pick<YearVersion, 'parts'>>): InLanguage<TopArt> | undefined =>
  parts.map(({ art }) => art).find((art) => art?.kind === 'desk') ?? undefined

/** Screen 1 of the longer text: the title and what the year is about. */
export function AiTop({
  text: { title, opening },
  label,
  art,
  note,
  locale,
  headlineRef,
}: {
  text: AiText['text']
  label: string
  art: InLanguage<TopArt>
  /** What the report had to do without. */
  note?: string | null
  locale: SiteLocale
  headlineRef: Ref<HTMLHeadingElement>
}) {
  return (
    <div className={css.top} data-low="">
      <Drawing art={art} />
      <div className={css.opening}>
        <p className={css.label}>{label}</p>
        <h1
          ref={headlineRef}
          tabIndex={-1}
          data-long={title.length > LONG_HEADLINE[locale] || undefined}
        >
          {title}
        </h1>
        {opening.map((paragraph) => (
          <p key={paragraph} className={css.lead}>
            {paragraph}
          </p>
        ))}
        {note && <p className={css.reason}>{note}</p>}
      </div>
    </div>
  )
}

/** A month of the tables begins with its order, and that already stands on the closed row. */
const withoutOrder = (text: string, order: string): string =>
  text.startsWith(order) ? text.slice(order.length).trim() || text : text

/** Everything under it, in the order of the text. The path of the twelve months is that of the tables. */
export function AiBody({
  text: { overview, parts, months, after },
  version,
  locale,
  button,
}: {
  text: AiText['text']
  version: InLanguage<YearVersion>
  locale: SiteLocale
  /** The way into the reader's calendar, under the months. */
  button: ReactNode
}) {
  const w = REPORT_WORDS[locale]
  return (
    <>
      <Part title={overview.heading}>
        <ul className={css.dates}>
          {overview.lines.map(({ when, text }) => (
            <li key={`${when} ${text}`}>
              {when && <strong>{when}</strong>} <span>{text}</span>
            </li>
          ))}
        </ul>
      </Part>
      <Parts parts={parts} />
      <MonthPath
        title={months.heading}
        lead={
          <>
            {months.lead.map((line) => `${line} `)}
            <span data-print-hide="">{w.ai.months}</span>
          </>
        }
        art={deskOf(version)}
        button={button}
        note={w.download}
      >
        {version.months.rows.map((row, at) => (
          <MonthLine key={row.month} row={row}>
            <Paragraphs of={[withoutOrder(months.rows[at].text, row.order)]} />
          </MonthLine>
        ))}
      </MonthPath>
      <Parts parts={after} />
    </>
  )
}
