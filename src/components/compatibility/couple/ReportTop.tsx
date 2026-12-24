import type { CSSProperties, ReactNode } from 'react'
import type { SiteLocale } from '@/components/site/links'
import { DAY_FIELDS, dayArtSrc } from '@/lib/compatibility/couplePicture/fields'
import type {
  CouplePersonView,
  CoupleReport,
  InShort,
  Why,
} from '@/lib/compatibility/coupleReport/types'
import css from './report.module.css'
import { COUPLE_WORDS } from './words'

/** The two colours of a person's picture, for everything on the page that belongs to that person. */
export function inColoursOf({ picture }: CouplePersonView): CSSProperties {
  const { field, pen } = DAY_FIELDS[picture]
  return { '--couple-field': field, '--couple-pen': pen } as CSSProperties
}

/** "the Mountain" at the start of a line: "The Mountain". */
export const atStart = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** In quotation marks, and what is quoted inside gets the small ones. */
export const quoted = (text: string) => `“${text.replace(/“/g, '‘').replace(/”/g, '’')}”`

/**
 * The small line under a sentence, "Why:" in front. A tap on it opens the old names below. Only the
 * first one on the page says so in words: a page full of "How we know" reads like a form, so further
 * down the underlined "Why:" is enough.
 */
export function Reason({
  why,
  locale,
  first = false,
}: {
  why: Why
  locale: SiteLocale
  first?: boolean
}) {
  const text = [why.text[locale], why.odds?.text[locale]].filter(Boolean).join(' ')
  const end = text.slice(0, 14).indexOf(':') + 1
  const label = text.slice(0, end)
  const words = (
    <>
      <strong>{why.how && !first ? <u>{label}</u> : label}</strong>
      {text.slice(end)}
    </>
  )
  if (!why.how) return <p className={css.reason}>{words}</p>
  return (
    <details className={css.reason}>
      <summary>
        {words}
        {first && (
          <>
            {' '}
            <u>{COUPLE_WORDS[locale].how}</u>
          </>
        )}
      </summary>
      <p>{why.how[locale]}</p>
    </details>
  )
}

/** A person's drawing on its colour, the name under it. */
export function PictureTile({ person, locale }: { person: CouplePersonView; locale: SiteLocale }) {
  const name = atStart(person.name ?? person.pictureName[locale])
  // A name can only go on in the next line after a hyphen or a space, so its longest piece must fit.
  const letters = Math.max(...name.split(/[\s-]/).map((piece) => piece.length))
  return (
    <figure
      className={css.tile}
      style={{ ...inColoursOf(person), '--couple-letters': letters } as CSSProperties}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a small svg file, nothing to optimize */}
      <img src={dayArtSrc(person.picture)} alt="" width={400} height={400} />
      <figcaption>{name}</figcaption>
    </figure>
  )
}

/** From this many letters on, the sentence is set a step smaller, so the button stays in sight. */
const LONG_LEAD: Record<SiteLocale, number> = { en: 42, ko: 24 }

export interface ReportTopProps {
  report: CoupleReport
  locale: SiteLocale
  /** Above everything on a page behind a link: who made it. */
  before?: ReactNode
  /** Right under the reason: the button that sends it. */
  children: ReactNode
}

/** The first screen: two drawings, one sentence about exactly these two, its reason, the button. */
export function ReportTop({ report, locale, before, children }: ReportTopProps) {
  const lead = report.lead.text[locale]
  return (
    <>
      {before}
      <div className={css.top}>
        <div className={css.band}>
          {report.people.map((person, i) => (
            <PictureTile key={i} person={person} locale={locale} />
          ))}
        </div>
        <div className={css.opening}>
          <p className={css.pairName}>
            {report.pairName.text[locale]}
            {/* One number is enough here: a rare headline brings its own. */}
            {!report.lead.why.odds && (
              <span> · {COUPLE_WORDS[locale].oneIn(report.pairName.odds.oneIn)}</span>
            )}
          </p>
          <h1 data-long={lead.length > LONG_LEAD[locale] || undefined}>{lead}</h1>
          <Reason why={report.lead.why} locale={locale} first />
          {report.underLead && <p className={css.under}>{report.underLead[locale]}</p>}
          <div className={css.send}>{children}</div>
        </div>
      </div>
    </>
  )
}

/** The two halves: what is easy, what takes work, and one reason for both. */
export function EasyAndWork({ inShort, locale }: { inShort: InShort; locale: SiteLocale }) {
  return (
    <>
      <div className={css.halves}>
        {[inShort.easy, inShort.work].map(
          (half) =>
            half && (
              <div key={half.id}>
                <b>{half.title[locale]}</b>
                <p className={css.sentence}>{half.text[locale]}</p>
              </div>
            )
        )}
      </div>
      <Reason why={inShort.why} locale={locale} />
    </>
  )
}
