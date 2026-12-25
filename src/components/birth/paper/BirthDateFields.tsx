'use client'

import { useState } from 'react'
import { SelectField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import styles from './birthFields.module.css'
import { BIRTH_WORDS } from './words'

type Part = 'year' | 'month' | 'day'
type Parts = Record<Part, string>

const FIRST_YEAR = 1900
const EMPTY: Parts = { year: '', month: '', day: '' }

const split = (iso: string): Parts => {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) ?? []
  return year ? { year, month: String(Number(month)), day: String(Number(day)) } : EMPTY
}
const join = ({ year, month, day }: Parts) =>
  year && month && day ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : ''

/** 29 for a February whose year is not chosen yet: 2000 was a leap year. */
const daysIn = ({ year, month }: Parts) =>
  month ? new Date(Date.UTC(Number(year || 2000), Number(month), 0)).getUTCDate() : 31

const upTo = (last: number) => Array.from({ length: last }, (_, i) => i + 1)

const monthName = (month: number, locale: SiteLocale) =>
  locale === 'ko'
    ? `${month}월`
    : new Date(Date.UTC(2000, month - 1, 1)).toLocaleDateString('en-US', {
        month: 'long',
        timeZone: 'UTC',
      })

export interface BirthDateFieldsProps {
  locale: SiteLocale
  /** 'YYYY-MM-DD', or '' while a part is missing. */
  value: string
  onChange: (value: string) => void
  /** The visitor's own birthday, so the browser may fill it in. */
  own?: boolean
  /** The form can't be sent without it. A date that was started must be finished either way. */
  required?: boolean
  now?: Date
}

/**
 * Month, day and year, each with the phone's own list. A calendar to page through would take
 * hundreds of taps to reach a birth year. What is chosen so far stays here; the form hears about
 * the date once all three parts are there.
 */
export function BirthDateFields({
  locale,
  value,
  onChange,
  own = false,
  required = false,
  now = new Date(),
}: BirthDateFieldsProps) {
  const w = BIRTH_WORDS[locale]
  const [parts, setParts] = useState(() => split(value))
  // Filled in from outside, for example with somebody who was saved before.
  const given = split(value)
  if (join(given) !== join(parts)) setParts(given)

  const choose = (part: Part, chosen: string) => {
    const next = { ...parts, [part]: chosen }
    // March 31, and then the month changes to April.
    if (Number(next.day) > daysIn(next)) next.day = String(daysIn(next))
    setParts(next)
    onChange(join(next))
  }

  const thisYear = now.getFullYear()
  const options: Record<Part, [value: number, label: string | number][]> = {
    month: upTo(12).map((m) => [m, monthName(m, locale)]),
    day: upTo(daysIn(parts)).map((d) => [d, locale === 'ko' ? `${d}일` : d]),
    year: upTo(thisYear - FIRST_YEAR + 1).map((back) => {
      const year = thisYear + 1 - back
      return [year, locale === 'ko' ? `${year}년` : year]
    }),
  }
  const order: Part[] = locale === 'ko' ? ['year', 'month', 'day'] : ['month', 'day', 'year']
  const started = order.some((part) => parts[part])

  return (
    <div className={styles.date} data-first={order[0]}>
      {order.map((part) => (
        <SelectField
          key={part}
          label={w[part]}
          autoComplete={own ? `bday-${part}` : 'off'}
          required={required || started}
          value={parts[part]}
          onChange={(event) => choose(part, event.target.value)}
        >
          <option value="">{w.pick[part]}</option>
          {options[part].map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </SelectField>
      ))}
    </div>
  )
}
