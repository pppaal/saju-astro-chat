import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { ANIMAL_NAMES } from '@/lib/zodiacYear/animals'
import { YEAR_LINES, type LineYear } from '@/lib/zodiacYear/lines'
import { kindsOf, type Seats } from '@/lib/zodiacYear/table'
import type { YearAnimal } from '@/lib/zodiacYear/types'
import styles from './table.module.css'
import { TABLE } from './words'

/**
 * What the year holds for everybody else at the table, so that two people have something to talk about.
 * Each animal gets its own line. Never write one about two of them together: it would be a verdict on two people.
 */
export function OthersHere({
  seats,
  me,
  locale,
  year,
}: {
  seats: Seats
  me: YearAnimal
  locale: SiteLocale
  year: LineYear
}) {
  const others = kindsOf(seats).filter((animal) => animal !== me)
  if (others.length === 0) return null
  return (
    <Section title={TABLE[locale].others}>
      <dl className={styles.others}>
        {others.map((animal) => (
          <div key={animal}>
            <dt>{ANIMAL_NAMES[animal][locale]}</dt>
            <dd>{YEAR_LINES[year][animal][locale]}</dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}
