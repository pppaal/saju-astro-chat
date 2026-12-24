'use client'

import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react'
import { Accordion } from '@/components/site/Accordion'
import { Button } from '@/components/site/Button'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { Loading } from '@/components/site/Loading'
import type { CoupleKind } from '@/lib/compatibility/coupleReport/types'
import { BirthdayField } from './BirthdayField'
import { Choices } from './Choices'
import type { CityFieldProps } from './CityField'
import {
  showTime,
  type CoupleDraft,
  type DraftChange,
  type DraftErrors,
  type DraftField,
  type PersonDraft,
} from './draft'
import { takeOverEarly } from './early'
import css from './form.module.css'
import { SavedPeople } from './SavedPeople'
import { COUPLE_WORDS } from './words'

/**
 * The search knows the cities of the world in two languages and weighs more than the rest of the page.
 * So it comes when somebody opens that part. If it does not come, the form is whole without it.
 */
const CityField = lazy<ComponentType<CityFieldProps>>(() =>
  import('./CityField').then(
    (part) => ({ default: part.CityField }),
    () => ({ default: () => null })
  )
)

/** The friend's half of the form is on the server already. */
export interface Invited {
  token: string
  name: string | null
  /** Null for an old link, which did not say what the two are. */
  kind: CoupleKind | null
}

const FIELD_ID: Record<DraftField, string> = {
  me: 'couple-me',
  them: 'couple-them',
  kind: 'couple-kind',
  myCity: 'couple-my-city',
  theirCity: 'couple-their-city',
}

const FOLD_ID = 'couple-more'
const NAME_ID = 'couple-form'

/** After a press on the button: to the first thing that is missing, out of the fold if need be. */
export function goToFirst(errors: DraftErrors): void {
  const first = (Object.keys(FIELD_ID) as DraftField[]).find((field) => errors[field])
  if (!first) return
  const fold = document.querySelector<HTMLDetailsElement>(`#${FOLD_ID} details`)
  if (fold && (first === 'myCity' || first === 'theirCity')) fold.open = true
  document.getElementById(FIELD_ID[first])?.focus()
}

export interface CoupleFormProps {
  locale: SiteLocale
  draft: CoupleDraft
  onChange: (part: DraftChange, field: DraftField) => void
  invited: Invited | null
  errors: DraftErrors
  busy: boolean
  /** What went wrong with the last try, and maybe a way on. */
  problem: ReactNode
  onSubmit: () => void
  onPickSaved: (person: PersonDraft) => void
  /** "Don't know their birthday? Let them add it." Null: that is not possible here. */
  onLetThemAdd: (() => void) | null
}

/** Two birthdays, one tap, one button. Everything else is folded away. */
export function CoupleForm({
  locale,
  draft,
  onChange,
  invited,
  errors,
  busy,
  problem,
  onSubmit,
  onPickSaved,
  onLetThemAdd,
}: CoupleFormProps) {
  const w = COUPLE_WORDS[locale]
  // The city list wakes up a big index on the server: not before somebody opens this part.
  const [opened, setOpened] = useState(false)
  const showsMore = opened || Boolean(errors.myCity || errors.theirCity)
  const asksKind = !invited?.kind

  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const here = form.current
    if (!here) return
    // Not onToggle around the fold: this event does not climb up, and newer React keeps to that.
    const unfold = () => setOpened(true)
    here.addEventListener('toggle', unfold, true)
    takeOverEarly(here)
    return () => here.removeEventListener('toggle', unfold, true)
  }, [])

  const person = (who: 'me' | 'them') => {
    const mine = who === 'me'
    const value = draft[who]
    const change = (part: Partial<PersonDraft>, field: DraftField = who) =>
      onChange({ [who]: part }, field)
    const more = [value.time && showTime(value.time, locale), value.place && value.city]
      .filter(Boolean)
      .join(', ')
    return { mine, value, change, more }
  }

  const birthdayRow = (who: 'me' | 'them') => {
    const { mine, value, change, more } = person(who)
    return (
      <div className={css.person}>
        <BirthdayField
          id={FIELD_ID[who]}
          locale={locale}
          label={mine ? w.yourBirthday : w.theirBirthday}
          own={mine}
          value={value.birthday}
          onChange={(birthday) => change({ birthday })}
          hint={more ? w.withMore(more) : undefined}
          error={errors[who]}
        />
        <TextField
          label={w.name}
          aria-label={mine ? w.yourName : w.theirName}
          placeholder={w.nameEmpty}
          autoComplete={mine ? 'given-name' : 'off'}
          autoCapitalize="words"
          maxLength={40}
          value={value.name}
          onChange={({ target }) => change({ name: target.value })}
        />
      </div>
    )
  }

  const moreFields = (who: 'me' | 'them') => {
    const { mine, value, change } = person(who)
    const field = mine ? 'myCity' : 'theirCity'
    return (
      <div role="group" aria-labelledby={`${FIELD_ID[who]}-more`}>
        <h4 id={`${FIELD_ID[who]}-more`}>{value.name.trim() || (mine ? w.yours : w.theirs)}</h4>
        <div className={css.time}>
          <TextField
            type="time"
            label={w.time}
            value={value.time}
            onChange={({ target }) => change({ time: target.value })}
          />
        </div>
        <Suspense
          fallback={
            <TextField
              id={FIELD_ID[field]}
              label={w.city}
              placeholder={w.cityExample}
              value={value.city}
              error={errors[field]}
              readOnly
            />
          }
        >
          <CityField
            id={FIELD_ID[field]}
            locale={locale}
            value={value.city}
            place={value.place}
            onChange={(city, place) => change({ city, place }, field)}
            error={errors[field]}
          />
        </Suspense>
      </div>
    )
  }

  return (
    <form
      ref={form}
      // Outside a window this sends nothing. Pressed before the scripts are there, the page stays.
      method="dialog"
      noValidate
      aria-labelledby={NAME_ID}
      className={css.form}
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) onSubmit()
      }}
    >
      <h2 id={NAME_ID} className={css.onlyRead}>
        {invited ? w.formNameInvited : w.formName}
      </h2>
      {birthdayRow('me')}
      {!invited && (
        <div className={css.other}>
          {birthdayRow('them')}
          <SavedPeople locale={locale} onPick={onPickSaved} />
          {onLetThemAdd && (
            <Button kind="quiet" compact onClick={onLetThemAdd}>
              {w.letThemAdd}
            </Button>
          )}
        </div>
      )}
      {asksKind && (
        <Choices
          id={FIELD_ID.kind}
          label={w.ask}
          options={(['dating', 'married', 'crush', 'friends'] as const).map((value) => ({
            value,
            label: w.kinds[value],
          }))}
          value={draft.kind}
          onChange={(kind) => onChange({ kind }, 'kind')}
          error={errors.kind}
        />
      )}
      <div className={css.go}>
        <Button type="submit" wide busy={busy} busyLabel={w.reading}>
          {w.read}
        </Button>
        {busy ? (
          <Loading locale={locale} label={w.readingHow} />
        ) : (
          <p>{invited ? w.notKeptInvited : w.notKept}</p>
        )}
        {!busy && problem}
      </div>
      <div id={FOLD_ID}>
        <Accordion
          items={[
            {
              title: w.more,
              body: (
                <div className={css.more}>
                  <p>{w.moreText}</p>
                  {showsMore && moreFields('me')}
                  {showsMore && !invited && moreFields('them')}
                </div>
              ),
            },
          ]}
        />
      </div>
    </form>
  )
}
