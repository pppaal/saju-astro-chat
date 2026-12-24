import type { ReactNode } from 'react'
import type { SiteLocale } from '@/components/site/links'
import type { CoupleReport } from '@/lib/compatibility/coupleReport/types'
import css from './report.module.css'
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

/** Side by side what both ticked and what only one did, by the names of the parts. */
export function BothTicks({
  report,
  locale,
  mine,
  theirs,
  sender,
}: {
  report: CoupleReport
  locale: SiteLocale
  mine: readonly string[]
  theirs: readonly string[]
  /** Who made the link. */
  sender: string
}) {
  const w = COUPLE_WORDS[locale].shared
  const { week, argument } = report
  const parts = [
    ...week.map(({ id, title }) => ({ id, title })),
    ...(argument ? [{ id: argument.starts.id, title: argument.title }] : []),
  ]
  const groups = [
    { who: w.both, has: (id: string) => mine.includes(id) && theirs.includes(id) },
    { who: w.onlyOne(sender), has: (id: string) => !mine.includes(id) && theirs.includes(id) },
    { who: w.onlyYou, has: (id: string) => mine.includes(id) && !theirs.includes(id) },
  ].map(({ who, has }) => ({
    who,
    titles: parts.filter(({ id }) => has(id)).map(({ title }) => title[locale]),
  }))
  return (
    <div role="status" className={css.bothTicks}>
      {groups.map(
        ({ who, titles }) =>
          titles.length > 0 && (
            <p key={who}>
              <b>{who}</b> {titles.join(', ')}
            </p>
          )
      )}
    </div>
  )
}
