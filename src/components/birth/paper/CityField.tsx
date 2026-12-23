'use client'

import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { splitCityDisplay, timeZoneLabel } from '@/components/birth/cityPickLabel'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { useCitySearch } from '@/hooks/calendar/useCitySearch'
import { formatCityForDropdown } from '@/lib/cities/formatter'
import styles from './birthFields.module.css'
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
  onChange: (city: PickedCity) => void
}

/** Type a few letters, pick the city. Only a picked city has a time zone, and the field says so. */
export function CityField({ locale, value, latitude, onChange }: CityFieldProps) {
  const w = BIRTH_WORDS[locale]
  const listId = useId()
  const {
    suggestions,
    openSug: open,
    setOpenSug: setOpen,
    isUserTyping: typing,
    cityErr,
    handleCityInputChange,
    handleCitySelect,
  } = useCitySearch(locale)
  const [marked, setMarked] = useState(-1)
  const [focused, setFocused] = useState(false)
  /** Which one it was, with its state and time zone: Springfield is in Illinois and in Missouri. */
  const [picked, setPicked] = useState<string | null>(null)

  // The last cities stay while the next ones are on their way, so nothing blinks between two letters.
  const shown = focused && (open || typing) ? suggestions : []
  type City = (typeof suggestions)[number]
  const nameOf = (hit: City) =>
    (locale === 'ko' ? hit.displayKr : hit.displayEn) ||
    formatCityForDropdown(hit.name, hit.country, locale)

  // There are more cities than fit: the arrow keys take the list along.
  useEffect(() => {
    document.getElementById(`${listId}-${marked}`)?.scrollIntoView({ block: 'nearest' })
  }, [listId, marked])

  const type = (city: string) => {
    setPicked(null)
    setMarked(-1)
    handleCityInputChange(city)
    onChange({ city, latitude: null, longitude: null, timeZone: null })
  }

  const pick = (hit: City) => {
    const { name, country, lat, lon, timezone = null } = handleCitySelect(hit)
    setPicked(nameOf(hit) + (timezone ? ` · ${timeZoneLabel(timezone, locale)}` : ''))
    setMarked(-1)
    onChange({
      city: formatCityForDropdown(name, country, locale),
      latitude: lat,
      longitude: lon,
      timeZone: timezone,
    })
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
        error={cityErr ?? undefined}
        value={value}
        placeholder={w.cityExample}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown.length > 0}
        aria-controls={shown.length ? listId : undefined}
        aria-activedescendant={shown[marked] ? `${listId}-${marked}` : undefined}
        onChange={(event) => type(event.target.value)}
        onFocus={() => {
          setFocused(true)
          setOpen(suggestions.length > 0)
        }}
        onBlur={() => setFocused(false)}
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
