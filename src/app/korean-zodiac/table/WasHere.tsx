'use client'

import { useState } from 'react'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { kindsOf, type Seats } from '@/lib/zodiacYear/table'
import type { YearAnimal } from '@/lib/zodiacYear/types'
import styles from './table.module.css'
import { TABLE } from './words'

/** For the sender whose table came back: a tap on her own animal instead of her birth year once more. */
export function WasHere({
  seats,
  locale,
  onAnimal,
}: {
  seats: Seats
  locale: SiteLocale
  onAnimal: (animal: YearAnimal) => void
}) {
  const w = TABLE[locale]
  const [open, setOpen] = useState(false)
  return (
    <div className={styles.wasHere}>
      <Button kind="quiet" compact aria-expanded={open} onClick={() => setOpen(!open)}>
        {w.sameSeat}
      </Button>
      {open && (
        <div className={styles.row}>
          {kindsOf(seats).map((animal) => (
            <Button key={animal} kind="second" compact onClick={() => onAnimal(animal)}>
              {w.iAm(animal)}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
