'use client'

/** "Which animal are you?" Works in the browser alone: the birthday is not sent and not kept. */
import { useEffect, useRef, useState } from 'react'
import { ButtonLink } from '@/components/site/Button'
import { Card } from '@/components/site/Card'
import { FieldRow, SelectField, TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { TextLink } from '@/components/site/TextLink'
import { ANIMAL_NAMES, animalOfYear } from '@/lib/zodiacYear/animals'
import { checkAnimal } from '@/lib/zodiacYear/checkAnimal'
import { dayText } from '@/lib/zodiacYear/format'
import { animalPath, ownTablePath } from '@/lib/zodiacYear/paths'
import type { YearAnimal, YearBorder } from '@/lib/zodiacYear/types'
import { CHECK } from '@/lib/zodiacYear/words/check'
import styles from './zodiacYear.module.css'

const digits = (typed: string) => typed.replace(/\D/g, '')

export function BirthdayCheck({
  borders,
  lines,
  pageYear,
  locale,
}: {
  /** From yearBorders(), one row per year. */
  borders: readonly YearBorder[]
  /** One line about the year for each animal. */
  lines: Record<YearAnimal, string>
  pageYear: number
  locale: SiteLocale
}) {
  const w = CHECK[locale]
  const [year, setYear] = useState('')
  const [leftYear, setLeftYear] = useState(false)
  const [month, setMonth] = useState('')
  const [day, setDay] = useState('')
  const yearField = useRef<HTMLInputElement>(null)
  const monthField = useRef<HTMLSelectElement>(null)

  // On a slow line somebody fills in the fields before our scripts arrive, and after "Back" the browser fills them in
  // itself. React hears neither, so we look once.
  useEffect(() => {
    setYear(digits(yearField.current?.value ?? ''))
    setMonth(monthField.current?.value ?? '')
  }, [])

  const born = /^\d{4}$/.test(year) ? Number(year) : null
  const border = borders.find((one) => one.year === born)
  const early = month === '01' || month === '02'
  const days = month === '01' ? 31 : new Date(born ?? 2000, 2, 0).getDate()

  return (
    <Section id="find" title={w.title} lead={w.lead}>
      <FieldRow>
        <TextField
          ref={yearField}
          label={w.year}
          inputMode="numeric"
          autoComplete="bday-year"
          maxLength={4}
          value={year}
          onChange={(e) => {
            setYear(digits(e.target.value))
            setLeftYear(false)
          }}
          onBlur={() => setLeftYear(true)}
          error={
            born && !border
              ? w.wrongYear(borders[0].year, borders[borders.length - 1].year)
              : leftYear && year && !born
                ? w.shortYear
                : undefined
          }
        />
        <SelectField
          ref={monthField}
          label={w.month}
          value={month}
          onChange={(e) => {
            setMonth(e.target.value)
            setDay('')
          }}
        >
          <option value="">{w.pick}</option>
          <option value="01">{w.january}</option>
          <option value="02">{w.february}</option>
          <option value="03">{w.later}</option>
        </SelectField>
        {early && (
          <SelectField label={w.day} value={day} onChange={(e) => setDay(e.target.value)}>
            <option value="">{w.pick}</option>
            {Array.from({ length: days }, (_, i) => String(i + 1)).map((one) => (
              <option key={one} value={one.padStart(2, '0')}>
                {one}
              </option>
            ))}
          </SelectField>
        )}
      </FieldRow>

      {/* Always there, so a screen reader hears the answer when it comes. */}
      <div role="status" className={styles.answer}>
        {border && (
          <Answer
            border={border}
            borders={borders}
            monthDay={early ? day && `${month}-${day}` : month && '03-01'}
            lines={lines}
            pageYear={pageYear}
            locale={locale}
          />
        )}
      </div>
    </Section>
  )
}

function Answer({
  border,
  borders,
  monthDay,
  lines,
  pageYear,
  locale,
}: {
  border: YearBorder
  borders: readonly YearBorder[]
  monthDay: string
  lines: Record<YearAnimal, string>
  pageYear: number
  locale: SiteLocale
}) {
  const w = CHECK[locale]
  const { year } = border
  const check = checkAnimal({ year, monthDay: monthDay || undefined }, borders)
  if (!check) return null

  const { plain, china, korea, saju, needsDay, hourDecides } = check
  const before = animalOfYear(year - 1)
  const animals = [...new Set(hourDecides ? [before, plain] : [saju, china, korea])]
  const only = animals.length === 1 ? animals[0] : null
  const startsOn = (start: string) => w.startsOn(dayText(`${year}-${start}`, locale))
  const calendars: [string, YearAnimal, string][] = [
    ...(hourDecides ? [] : [[w.saju, saju, border.ipchun] as [string, YearAnimal, string]]),
    [w.china, china, border.china],
    [w.korea, korea, border.korea],
  ]

  return (
    <Card
      title={only ? (needsDay ? w.likely(only) : w.sure(only)) : w.depends}
      art={only ?? undefined}
    >
      {hourDecides && <p>{w.hourDecides(before, plain)}</p>}
      {only ? (
        <>
          <p>
            {needsDay
              ? w.addDay(before)
              : only === plain
                ? w.allAgree
                : `${w.allAgree} ${w.listSays(plain)}`}
          </p>
          {!needsDay && <p>{lines[only]}</p>}
        </>
      ) : (
        <dl className={styles.calendars}>
          {calendars.map(([calendar, animal, start]) => (
            <div key={calendar}>
              <dt>{calendar}</dt>
              <dd>
                <strong>{ANIMAL_NAMES[animal][locale]}</strong>, {startsOn(start)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {monthDay >= '02-03' && monthDay <= '02-05' && <p>{w.abroad}</p>}
      <div className={styles.ways}>
        {animals.map((animal) => (
          <ButtonLink key={animal} kind={only ? 'main' : 'second'} href={animalPath(animal)}>
            {w.open(animal, pageYear)}
          </ButtonLink>
        ))}
        {only && <TextLink href={ownTablePath(only)}>{w.seat}</TextLink>}
      </div>
    </Card>
  )
}
