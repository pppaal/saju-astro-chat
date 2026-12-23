import type { SiteLocale } from '@/components/site/links'
import { dayText, rangeText, timeText } from '@/lib/zodiacYear/format'
import type { BirthYear } from '@/lib/zodiacYear/types'
import { SHARED } from '@/lib/zodiacYear/words/shared'
import styles from './zodiacYear.module.css'

const WITH_YEAR = { short: true, year: true }

/** One row per birth year: when its animal begins and ends, by the moon and by the sun. */
export function BirthYears({
  birthYears,
  locale,
}: {
  birthYears: readonly BirthYear[]
  locale: SiteLocale
}) {
  const w = SHARED[locale]
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          {w.columns.map((title) => (
            <th key={title} scope="col">
              {title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {birthYears.map(({ year, element, lunar, lunarKorea, saju }) => {
          const { newYork, losAngeles } = saju.from
          return (
            <tr key={year}>
              <th scope="row">
                {year}
                <small>{w.elements[element]}</small>
              </th>
              <td>
                {rangeText(lunar, locale, WITH_YEAR)}
                {lunarKorea && <small>{w.inKorea(rangeText(lunarKorea, locale, WITH_YEAR))}</small>}
              </td>
              <td>
                {dayText(newYork.day, locale, WITH_YEAR)}, <span>{timeText(newYork, locale)}</span>
                {losAngeles.day !== newYork.day && (
                  <small>{w.inLosAngeles(dayText(losAngeles.day, locale, { short: true }))}</small>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
