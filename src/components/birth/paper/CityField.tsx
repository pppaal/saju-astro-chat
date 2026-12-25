'use client'

import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { splitCityDisplay, timeZoneLabel } from '@/components/birth/cityPickLabel'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { timezoneFromCoordinates } from '@/lib/datetime/resolveTimezone'
import styles from './birthFields.module.css'
import { cityOf } from './cityName'
import { useCities, type City } from './useCities'
import { BIRTH_WORDS } from './words'

export interface PickedCity {
  city: string
  latitude: number | null
  longitude: number | null
  timeZone: string | null
}

export interface CityFieldProps {
  locale: SiteLocale
  value: string
  /** null: there is a name, but no place on the map yet. */
  latitude?: number | null
  /** What stands in the empty field, instead of the usual example. */
  example?: string
  onChange: (patch: Partial<PickedCity>) => void
}

/** Type a few letters, pick the city. Only a picked city has a time zone, and the field says so. */
export function CityField({ locale, value, latitude, example, onChange }: CityFieldProps) {
  const w = BIRTH_WORDS[locale]
  const listId = useId()
  /** Only what is typed now is searched for, never a stored city. */
  const [typed, setTyped] = useState('')
  const { cities, problem } = useCities(typed)
  const [open, setOpen] = useState(false)
  const [marked, setMarked] = useState(-1)
  /** Which one it was, with its state and time zone: Springfield is in Illinois and in Missouri. */
  const [picked, setPicked] = useState<string | null>(null)

  const shown = open ? cities : []
  const nameOf = (hit: City) =>
    (locale === 'ko' ? hit.displayKr : hit.displayEn) || cityOf(hit, locale)

  // There are more cities than fit: the arrow keys take the list along.
  useEffect(() => {
    document.getElementById(`${listId}-${marked}`)?.scrollIntoView({ block: 'nearest' })
  }, [listId, marked])

  // Only a Korean page loads the Korean names, for a city that was stored in English.
  useEffect(() => {
    if (locale !== 'ko' || typeof latitude !== 'number' || /[가-힣]/.test(value)) return
    let gone = false
    import('@/lib/cities/formatter').then(
      ({ localizeStoredCity }) => {
        if (!gone) onChange({ city: localizeStoredCity(value, 'ko') })
      },
      () => undefined // The English name stays.
    )
    return () => {
      gone = true
    }
    // The parent hands over a new function each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, latitude, value])

  const type = (city: string) => {
    setTyped(city)
    setOpen(true)
    setMarked(-1)
    setPicked(null)
    onChange({ city, latitude: null, longitude: null, timeZone: null })
  }

  const pick = (hit: City) => {
    const timeZone = hit.timezone ?? timezoneFromCoordinates(hit.lat, hit.lon)
    setTyped('')
    setOpen(false)
    setMarked(-1)
    setPicked(nameOf(hit) + (timeZone ? ` · ${timeZoneLabel(timeZone, locale)}` : ''))
    onChange({ city: cityOf(hit, locale), latitude: hit.lat, longitude: hit.lon, timeZone })
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!shown.length) return
    const { key } = event
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      const step = key === 'ArrowDown' ? 1 : -1
      const from = marked < 0 && step < 0 ? 0 : marked
      setMarked((from + step + shown.length) % shown.length)
    } else if (key === 'Enter' && shown[marked]) pick(shown[marked])
    else if (key === 'Escape') {
      setOpen(false)
      setMarked(-1)
      // Only the list, not the window the field stands in.
      event.stopPropagation()
      event.nativeEvent.stopImmediatePropagation()
    } else return
    event.preventDefault()
  }

  const notPicked = value.trim() !== '' && latitude === null
  return (
    <div>
      <TextField
        label={w.city}
        hint={picked ?? (notPicked ? w.cityPick : value ? undefined : w.cityNote)}
        error={problem ? w.cityProblem[problem] : undefined}
        value={value}
        placeholder={example ?? w.cityExample}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown.length > 0}
        aria-controls={shown.length ? listId : undefined}
        aria-activedescendant={shown[marked] ? `${listId}-${marked}` : undefined}
        onChange={(event) => type(event.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {shown.length > 0 && (
        <ul id={listId} role="listbox" aria-label={w.cities} className={styles.cities}>
          {shown.map((hit, i) => {
            const { primary, secondary } = splitCityDisplay(
              nameOf(hit),
              locale === 'ko' ? (hit.nameKr ?? hit.name) : hit.name
            )
            return (
              <li
                key={`${hit.name} ${hit.lat} ${hit.lon}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === marked}
                // The field keeps the focus, so the tap arrives before the list goes away.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(hit)}
              >
                <strong>{primary}</strong>
                {secondary && <span>{secondary}</span>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
