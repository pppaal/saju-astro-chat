import type { ReactNode } from 'react'
import type { SiteLocale } from '@/components/site/links'
import type { CoupleReport, Who } from '@/lib/compatibility/coupleReport/types'
import { lineAbout } from './lineAbout'
import css from './report.module.css'
import { tickable } from './ReportBody'
import { COUPLE_WORDS } from './words'

/** Under the argument, the last thing to tick: how many are right, and what to do with that. */
export function TicksBox({
  right,
  of,
  locale,
  children,
}: {
  right: number
  of: number
  locale: SiteLocale
  children?: ReactNode
}) {
  return (
    <div className={css.ticksBox}>
      {right > 0 && (
        <p role="status" className={css.right}>
          {COUPLE_WORDS[locale].right(right, of)}
        </p>
      )}
      {children}
    </div>
  )
}

/** Side by side what both ticked and what only one did, in the words of the lines about the reader. */
export function BothTicks({
  report,
  locale,
  mine,
  theirs,
  reader,
}: {
  report: CoupleReport
  locale: SiteLocale
  mine: readonly string[]
  theirs: readonly string[]
  reader: Who
}) {
  const w = COUPLE_WORDS[locale].shared
  const sender = report.people[reader === 0 ? 1 : 0].label[locale]
  const me = report.people[reader].label[locale]
  const groups = [
    { who: w.both, has: (id: string) => mine.includes(id) && theirs.includes(id) },
    { who: w.onlyOne(sender), has: (id: string) => !mine.includes(id) && theirs.includes(id) },
    { who: w.onlyYou, has: (id: string) => mine.includes(id) && !theirs.includes(id) },
  ].map(({ who, has }) => ({ who, lines: tickable(report).filter(({ id }) => has(id)) }))
  return (
    <div role="status">
      <dl className={css.bothTicks}>
        {groups.map(
          ({ who, lines }) =>
            lines.length > 0 && (
              <div key={who}>
                <dt>{who}</dt>
                {lines.map(({ id, text }) => (
                  <dd key={id}>{lineAbout(text[locale], me)}</dd>
                ))}
              </div>
            )
        )}
      </dl>
    </div>
  )
}
