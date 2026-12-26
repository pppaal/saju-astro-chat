'use client'

import { SelectField, TextField, TickField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { BirthDateFields } from './BirthDateFields'
import styles from './birthFields.module.css'
import { CityField } from './CityField'
import { BIRTH_WORDS } from './words'

/** What the fields hold. */
export interface BirthDraft {
  /** 'YYYY-MM-DD', or '' while a part of the date is missing. */
  birthDate: string
  /** 'HH:MM' */
  birthTime: string
  timeUnknown: boolean
  gender: 'male' | 'female' | ''
  city: string
  latitude: number | null
  longitude: number | null
  timeZone: string | null
}

export const EMPTY_BIRTH: BirthDraft = {
  birthDate: '',
  birthTime: '',
  timeUnknown: false,
  gender: '',
  city: '',
  latitude: null,
  longitude: null,
  timeZone: null,
}

export interface BirthFieldsProps {
  locale: SiteLocale
  value: BirthDraft
  onChange: (patch: Partial<BirthDraft>) => void
  /** The visitor's own birthday, so the browser may fill it in. */
  own?: boolean
  /** The form can't be sent without date, time (or the tick) and gender. The city is never needed. */
  required?: boolean
  /** For a form that works without a gender: the line under the field, which says why we ask all the same. */
  genderNote?: string
  /** What stands in the empty city field, when it knows better than an example. */
  cityExample?: string
  /** Names the time field, for a form that sends somebody straight there. */
  timeId?: string
}

/**
 * Birth date, time, gender and city, on paper. Put them in a <form> with its own button: the browser
 * itself says what is missing. We never guess a gender, because the 10-year cycles depend on it.
 */
export function BirthFields({
  locale,
  value,
  onChange,
  own,
  required = false,
  genderNote,
  cityExample,
  timeId,
}: BirthFieldsProps) {
  const w = BIRTH_WORDS[locale]
  const { birthDate, birthTime, timeUnknown, gender, city, latitude } = value
  return (
    <div className={styles.fields}>
      <BirthDateFields
        locale={locale}
        value={birthDate}
        onChange={(next) => onChange({ birthDate: next })}
        own={own}
        required={required}
      />
      <div>
        <div className={styles.time}>
          <TextField
            id={timeId}
            type="time"
            label={w.time}
            value={birthTime}
            disabled={timeUnknown}
            required={required && !timeUnknown}
            onChange={(event) => onChange({ birthTime: event.target.value })}
          />
        </div>
        <div className={styles.unknown}>
          <TickField
            checked={timeUnknown}
            onChange={({ target }) =>
              onChange(
                target.checked ? { timeUnknown: true, birthTime: '' } : { timeUnknown: false }
              )
            }
          >
            {w.noTime}
          </TickField>
        </div>
        <p role="status" className={styles.note}>
          {timeUnknown && w.noTimeNote}
        </p>
      </div>
      <SelectField
        label={w.gender}
        hint={genderNote ?? w.genderNote}
        value={gender}
        required={!genderNote && (required || birthDate !== '')}
        onChange={(event) => onChange({ gender: event.target.value as BirthDraft['gender'] })}
      >
        <option value="">{w.pick.gender}</option>
        <option value="female">{w.female}</option>
        <option value="male">{w.male}</option>
      </SelectField>
      <CityField
        locale={locale}
        value={city}
        latitude={latitude}
        example={cityExample}
        onChange={onChange}
      />
    </div>
  )
}
