'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import styles from './table.module.css'
import { TABLE } from './words'

/** Great-grandparents may sit down too. */
const FIRST_YEAR = 1900

/** Every number that is complete enough to be the year, also in a whole birthday: 03/14/1987, 1987-03-14, 03141987. */
const complete = (text: string) =>
  text
    .split(/\D+/)
    .flatMap((digits) =>
      digits.length === 8
        ? [digits.slice(0, 4), digits.slice(4)]
        : digits.length === 4
          ? digits
          : []
    )
    .map(Number)

/**
 * Four digits, and the animal is there: no button to press. The year goes to onYear and nowhere else.
 * While the field is on the page, the cookie notice waits (data-bottom-cards-aside in globals.css).
 */
export function YearField({
  label,
  hint,
  lastYear,
  locale,
  autoFocus,
  onYear,
}: {
  label: string
  hint: string
  lastYear: number
  locale: SiteLocale
  /** Only after a tap that asked for the field, never when the page opens. */
  autoFocus?: boolean
  onYear: (year: number) => void
}) {
  const w = TABLE[locale].year
  const input = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState('')
  const [left, setLeft] = useState(false)
  const isWrong = complete(typed).length > 0
  const isShort = left && typed.length > 0

  function change(value: string) {
    const text = value.replace(/[^\d/. -]/g, '').slice(0, 14)
    const year = complete(text).find((one) => one >= FIRST_YEAR && one <= lastYear)
    setTyped(year ? '' : text)
    setLeft(false)
    if (year) onYear(year)
  }

  // On a slow line somebody types before our scripts arrive. The year stands in the field, and nobody has heard it yet.
  const catchUp = useEffectEvent(() => {
    if (input.current?.value) change(input.current.value)
  })
  useEffect(() => {
    // A moment later: only then does Next follow a new address.
    const soon = setTimeout(() => catchUp())
    return () => clearTimeout(soon)
  }, [])

  return (
    <form
      className={styles.year}
      data-bottom-cards-aside=""
      onSubmit={(e) => {
        e.preventDefault()
        setLeft(true)
      }}
    >
      <TextField
        ref={input}
        label={label}
        hint={hint}
        error={isWrong ? w.wrong(FIRST_YEAR, lastYear) : isShort ? w.short : undefined}
        inputMode="numeric"
        autoComplete="off"
        autoFocus={autoFocus}
        value={typed}
        onChange={(e) => change(e.target.value)}
        onBlur={() => setLeft(true)}
      />
    </form>
  )
}
