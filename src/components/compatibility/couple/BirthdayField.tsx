'use client'

import { useId, useLayoutEffect, useRef, type ChangeEvent } from 'react'
import field from '@/components/site/Field.module.css'
import type { SiteLocale } from '@/components/site/links'
import { restOfMask, settleBirthday, typeBirthday, type Day } from './birthday'
import css from './form.module.css'
import { COUPLE_WORDS } from './words'

export interface BirthdayFieldProps {
  locale: SiteLocale
  label: string
  /** As it stands in the field: "03 / 14 / 1992". */
  value: string
  onChange: (value: string) => void
  id?: string
  hint?: string
  error?: string
  /** The visitor's own birthday: the browser may fill it in. */
  own?: boolean
}

/** Only here, in the browser, the clock is read: a short year needs to know the century. */
export function today(): Day {
  const now = new Date()
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() }
}

/** One field with the phone's own number keys. The slashes come by themselves. */
export function BirthdayField({
  locale,
  label,
  value,
  onChange,
  id: given,
  hint,
  error,
  own = false,
}: BirthdayFieldProps) {
  const made = useId()
  const id = given ?? made
  const w = COUPLE_WORDS[locale]
  const input = useRef<HTMLInputElement>(null)
  /** How many digits stand behind the caret after a change in the middle of the date. */
  const behind = useRef<number | null>(null)

  useLayoutEffect(() => {
    const left = behind.current
    behind.current = null
    if (left === null || !input.current) return
    let at = value.length
    for (let open = left; open > 0 && at > 0; at--) if (/\d/.test(value[at - 1])) open--
    input.current.setSelectionRange(at, at)
  }, [value])

  const type = ({ target }: ChangeEvent<HTMLInputElement>) => {
    const caret = target.selectionStart ?? target.value.length
    const rest = target.value.slice(caret).replace(/\D/g, '').length
    behind.current = rest || null
    onChange(typeBirthday(value, target.value, locale))
  }

  return (
    <div className={field.field}>
      <label htmlFor={id}>{label}</label>
      <span className={css.date}>
        <input
          ref={input}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete={own ? 'bday' : 'off'}
          maxLength={24}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-order${hint || error ? ` ${id}-note` : ''}`}
          onChange={type}
          onFocus={({ target }) => {
            // A full date is usually replaced, not mended.
            if (!restOfMask(value, w.mask)) setTimeout(() => target.select())
          }}
          onBlur={() => {
            const settled = settleBirthday(value, locale, today())
            if (settled !== value) onChange(settled)
          }}
        />
        <span aria-hidden="true" className={css.mask}>
          <span>{value}</span>
          {restOfMask(value, w.mask)}
        </span>
      </span>
      <span id={`${id}-order`} hidden>
        {w.birthdayAria}
      </span>
      {error ? (
        <p id={`${id}-note`} role="alert" className={field.error}>
          {error}
        </p>
      ) : (
        hint && <p id={`${id}-note`}>{hint}</p>
      )}
    </div>
  )
}
