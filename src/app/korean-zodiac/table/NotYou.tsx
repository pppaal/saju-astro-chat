'use client'

import { useState } from 'react'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { TextLink } from '@/components/site/TextLink'
import { HUB_PATH } from '@/lib/zodiacYear/paths'
import { YEAR_ANIMALS, type YearAnimal } from '@/lib/zodiacYear/types'
import type { OwnSeat } from './ownSeat'
import styles from './table.module.css'
import { TABLE } from './words'

/** The way out of a wrong answer: born before the zodiac year began, the wrong year, or a second seat for one person. */
export function NotYou({
  own: { me, sure },
  locale,
  onAnimal,
  onAgain,
  onSameSeat,
}: {
  own: OwnSeat
  locale: SiteLocale
  onAnimal: (animal: YearAnimal) => void
  onAgain: () => void
  /** Only when somebody with my animal sat here before me: it may have been me. */
  onSameSeat?: () => void
}) {
  const w = TABLE[locale]
  const [open, setOpen] = useState(false)
  const before = YEAR_ANIMALS[(YEAR_ANIMALS.indexOf(me) + 11) % 12]
  return (
    <div className={styles.notYou}>
      {!sure && (
        <Button kind="quiet" compact aria-expanded={open} onClick={() => setOpen(!open)}>
          {w.early.open}
        </Button>
      )}
      <Button kind="quiet" compact onClick={onAgain}>
        {w.notYou}
      </Button>
      {onSameSeat && (
        <Button kind="quiet" compact onClick={onSameSeat}>
          {w.sameSeat}
        </Button>
      )}
      {open && !sure && (
        <div>
          <p>{w.early.text(before)}</p>
          <div className={styles.row}>
            <Button kind="second" compact onClick={() => onAnimal(before)}>
              {w.early.yes(before)}
            </Button>
            <TextLink href={`${HUB_PATH}#find`}>{w.early.check}</TextLink>
          </div>
        </div>
      )}
    </div>
  )
}
