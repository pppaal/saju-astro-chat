import { Meter } from '@/components/site/Article'
import type { SiteLocale } from '@/components/site/links'
import { rangeText } from '@/lib/zodiacYear/format'
import type { AnimalMonth, AnimalYearWords } from '@/lib/zodiacYear/types'
import { SHARED } from '@/lib/zodiacYear/words/shared'
import { markOf, type Marks } from './marks'
import styles from './zodiacYear.module.css'

/** Steady months and those that feed you speak for themselves. The others get their reason. */
const NEEDS_REASON = [5, 2, 1]

/** The twelve months in order. The four that stand out also get a sentence of their own. */
export function Months({
  months,
  marks,
  notes,
  locale,
  year,
}: {
  months: readonly AnimalMonth[]
  marks: Marks
  notes: AnimalYearWords['monthNotes']
  locale: SiteLocale
  year: number
}) {
  const w = SHARED[locale]
  return (
    <ol className={styles.months}>
      {months.map(({ monthAnimal, starts, through, relation, grade, kind }, place) => {
        const range = { first: starts.newYork.day, last: through }
        const note = notes[monthAnimal]?.[locale]
        const reason = NEEDS_REASON.includes(grade) && w.reason(relation, monthAnimal)
        // From January on it isn't the page's year any more.
        const inYear = !range.first.startsWith(String(year))
        return (
          <li key={monthAnimal} data-mark={markOf(place, marks)}>
            <div>
              <strong>{rangeText(range, locale, { short: true, lastYear: inYear })}</strong>
              <small>{w.monthOf(monthAnimal)}</small>
            </div>
            <div className={styles.kind}>
              <Meter value={grade} />
              {w.kinds[kind]}
            </div>
            {(reason || note) && <p>{[reason, note].filter(Boolean).join(' ')}</p>}
          </li>
        )
      })}
    </ol>
  )
}
