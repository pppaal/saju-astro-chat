'use client'

import { useState } from 'react'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { animalOfYear } from '@/lib/zodiacYear/animals'
import { isFull, leaveSeat, takeSeat, type Seats } from '@/lib/zodiacYear/table'
import type { YearAnimal } from '@/lib/zodiacYear/types'
import styles from './table.module.css'
import { TABLE } from './words'
import { YearField } from './YearField'

/** More people on one phone: every birth year is one more person. */
export function MoreSeats({
  seats,
  lastYear,
  locale,
  onSeats,
}: {
  seats: Seats
  lastYear: number
  locale: SiteLocale
  onSeats: (seats: Seats) => void
}) {
  const w = TABLE[locale]
  const [last, setLast] = useState<{ born: number; animal: YearAnimal } | null>(null)
  const [field, setField] = useState(0)

  function seat(born: number) {
    const animal = animalOfYear(born)
    setLast({ born, animal })
    onSeats(takeSeat(seats, animal))
  }

  function takeBack(animal: YearAnimal) {
    setLast(null)
    setField((n) => n + 1) // A fresh field takes the focus, because the pressed button is gone.
    onSeats(leaveSeat(seats, animal))
  }

  return (
    <>
      {isFull(seats) ? (
        <p>{w.full}</p>
      ) : (
        <YearField
          key={field}
          label={w.add.label}
          hint={w.add.hint}
          lastYear={lastYear}
          locale={locale}
          autoFocus
          onYear={seat}
        />
      )}
      <div className={styles.satDown}>
        <p role="status">{last && w.satDown(last.born, last.animal)}</p>
        {last && (
          <Button kind="quiet" compact onClick={() => takeBack(last.animal)}>
            {w.takeBack}
          </Button>
        )}
      </div>
    </>
  )
}
