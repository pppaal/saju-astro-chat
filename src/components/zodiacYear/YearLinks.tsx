import { Facts } from '@/components/site/Article'
import type { SiteLocale } from '@/components/site/links'
import { TextLink } from '@/components/site/TextLink'
import { fromOldSlug } from '@/lib/zodiacYear/animals'
import { hubName } from '@/lib/zodiacYear/page'
import { HUB_PATH, animalPath } from '@/lib/zodiacYear/paths'
import { SHARED } from '@/lib/zodiacYear/words/shared'
import { yearFor } from '@/lib/zodiacYear/yearFor'
import styles from './zodiacYear.module.css'

/**
 * One line on an older page: the way to the year of the animals it is about, or of all twelve. `of` takes the words
 * from the older addresses ("sheep"). When the year is over and the next one isn't written, the line is gone.
 */
export function YearLinks({
  of = [],
  locale,
  now = new Date(),
}: {
  of?: readonly string[]
  locale: SiteLocale
  now?: Date
}) {
  const { year, over } = yearFor(now)
  if (over) return null

  const { one, several, all } = SHARED[locale].wayIn
  const animals = [...new Set(of.map(fromOldSlug))].filter((animal) => animal !== null)
  const words = animals.length > 1 ? several : one
  const links = animals.length
    ? animals.map((animal) => ({ href: animalPath(animal), label: words(animal, year) }))
    : [{ href: HUB_PATH, label: all(hubName(year)[locale]) }]
  return (
    <div className={styles.wayIn}>
      <Facts
        items={links.map(({ href, label }) => (
          <TextLink key={href} href={href}>
            {label}
          </TextLink>
        ))}
      />
    </div>
  )
}
