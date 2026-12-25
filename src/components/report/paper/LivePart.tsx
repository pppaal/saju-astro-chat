import { Fragment } from 'react'
import type { SiteLocale } from '@/components/site/links'
import { Prose } from '@/components/site/Prose'
import { Section } from '@/components/site/Section'
import { areaName } from '@/lib/report/facts/themeFacts'
import type { Cross } from '@/lib/report/facts/typeFacts'
import { REPORT_WORDS } from './words'

/** What to do with all this: lean on what both see, use both sides where they differ, build the rest. */
export function LivePart({ locale, rows }: { locale: SiteLocale; rows: Cross['rows'] }) {
  const w = REPORT_WORDS[locale].live
  const plain = rows.filter(({ karmaAxis }) => !karmaAxis)
  const lines = [
    { ...w.you, rows: plain.filter(({ tone }) => tone === 'resonant') },
    { ...w.balance, rows: plain.filter(({ tone }) => tone === 'tension') },
    { ...w.lifelong, rows: rows.filter(({ karmaAxis }) => karmaAxis) },
  ].filter((line) => line.rows.length > 0)
  if (!lines.length) return null
  return (
    <Section title={w.title}>
      <Prose>
        {lines.map(({ title, text, rows: own }) => (
          <Fragment key={title}>
            <h3>{title}</h3>
            <p>
              <strong>{own.map((row) => areaName(row, locale)).join(', ')}</strong>
            </p>
            <p>{text}</p>
          </Fragment>
        ))}
      </Prose>
    </Section>
  )
}
