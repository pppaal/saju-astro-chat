import { InkArt } from '@/components/site/InkArt'
import type { SiteLocale } from '@/components/site/links'
import { peopleOf, topWords, type Seats } from '@/lib/zodiacYear/table'
import { looksRight, TABLE_PLACES } from '@/lib/zodiacYear/tableLayout'
import { YEAR_ANIMALS, type YearAnimal } from '@/lib/zodiacYear/types'
import styles from './table.module.css'
import { TABLE } from './words'

/** The same table as in the preview picture: whoever sits there is in ink, everybody else is a shadow. */
export function TwelveTable({
  seats,
  me,
  locale,
}: {
  seats: Seats
  /** My own seat gets a sign. */
  me?: YearAnimal
  locale: SiteLocale
}) {
  const w = TABLE[locale]
  const { big, small } = topWords(seats)
  return (
    <div role="img" aria-label={w.picture(seats)} className={styles.table}>
      {YEAR_ANIMALS.map((animal) => {
        const [column, row] = TABLE_PLACES[animal]
        const people = peopleOf(seats, animal)
        const sign = [animal === me && w.you, people > 1 && `×${people}`].filter(Boolean).join(' ')
        return (
          <div
            key={animal}
            style={{ gridColumn: column + 1, gridRow: row + 1 }}
            data-empty={(seats.length > 0 && people === 0) || undefined}
            data-turned={looksRight(animal) || undefined}
          >
            <InkArt name={animal} height={64} first />
            {sign && <span>{sign}</span>}
          </div>
        )
      })}
      <p>
        {big[locale].map((line) => (
          <b key={line}>{line}</b>
        ))}
        <span>{small[locale]}</span>
      </p>
    </div>
  )
}
