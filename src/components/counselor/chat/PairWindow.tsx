'use client'

import { useId, useState, type FormEvent } from 'react'
import { getStoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { getLatestPair } from '@/app/compatibility/lib/recentPairs'
import { BirthFields, EMPTY_BIRTH, type BirthDraft } from '@/components/birth/paper/BirthFields'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { SelectField, TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import site from '@/components/site/site.module.css'
import type { Relation } from '@/lib/compatibility/relationTypes'
import { resolveBirthTimezoneOnDevice } from '@/lib/datetime/resolveTimezone'
import { isBirthTimeUnknown } from '@/lib/saju/birthTimeAnchor'
import { getUserTimezone } from '@/lib/saju/timezone'
import { Problem } from './Problem'
import { cityLeftOpen, draftOf, SavedPeople, useSavedPeople, type SavedPerson } from './savedPeople'
import { CHAT_WORDS, dayWords } from './words'
import styles from './chat.module.css'

export { savedPeopleReady } from './savedPeople'

/** One of the two people, as the couple chat keeps them. */
export interface PairPerson {
  name: string
  /** 1991-03-04 */
  date: string
  /** 14:35. '00:00' also stands for "not known"; timeUnknown says which it is. */
  time: string
  timeUnknown?: boolean
  city: string
  latitude?: number
  longitude?: number
  timeZone?: string
  /** Who the second person is to the first. */
  relation?: string
  gender?: 'M' | 'F' | 'Male' | 'Female'
}

export interface PairWindowProps {
  locale: SiteLocale
  /** The two people of this chat, to correct them. Without: the visitor, and an empty second person. */
  start?: readonly PairPerson[] | null
  /** Questions were asked already. They were read from what stood here before, so a new chat begins. */
  restarts?: boolean
  onClose: () => void
  onSubmit: (people: PairPerson[]) => void
}

interface Draft {
  /** Which saved person the fields were filled with. They start afresh with each. */
  from?: string
  name: string
  relation: Relation | ''
  birth: BirthDraft
}

/** The two people of a couple chat. */
export default function PairWindow({
  locale,
  start,
  restarts,
  onClose,
  onSubmit,
}: PairWindowProps) {
  const w = CHAT_WORDS[locale]
  const formId = useId()
  const saved = useSavedPeople()
  const correcting = start?.length === 2
  const [people, setPeople] = useState(() => (correcting ? start.map(toDraft) : newPair()))
  /** A list of saved people helps only when it has somebody who wasn't in the form from the start. */
  const [atFirst] = useState(people)
  const offered = saved.some((one) => !atFirst.some((person) => isSame(person, one))) ? saved : []
  /** The visitor is known already: one line instead of a whole form. */
  const [folded, setFolded] = useState(() => !correcting && isComplete(people[0]))
  const [problem, setProblem] = useState<{ at: number; words: string } | null>(null)

  const change = (at: number, next: (before: Draft) => Draft) => {
    setPeople((all) => all.map((one, i) => (i === at ? next(one) : one)))
    setProblem(null)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    for (const [at, { birth }] of people.entries()) {
      if (!birth.birthDate) return setProblem({ at, words: w.noDate[at] })
      if (cityLeftOpen(birth)) return setProblem({ at, words: w.pickCity })
    }
    onSubmit(people.map(toPerson))
  }

  const fields = ({ from, name, relation, birth }: Draft, at: number) => (
    <>
      <SavedPeople
        locale={locale}
        people={offered}
        onPick={(one) => change(at, (before) => ({ ...before, ...pickedFrom(one) }))}
      />
      <TextField
        label={w.name}
        value={name}
        maxLength={100}
        required
        // Spaces alone are no name.
        pattern=".*\S.*"
        autoComplete={at === 0 ? 'name' : 'off'}
        onChange={(event) => change(at, (before) => ({ ...before, name: event.target.value }))}
      />
      <BirthFields
        key={from}
        locale={locale}
        value={birth}
        own={at === 0}
        onChange={(patch) =>
          change(at, (before) => ({ ...before, birth: { ...before.birth, ...patch } }))
        }
      />
      {at === 1 && (
        <SelectField
          label={w.relation}
          value={relation}
          onChange={(event) =>
            change(at, (before) => ({ ...before, relation: event.target.value as Relation }))
          }
        >
          {!relation && <option value="">{w.pickSaved}</option>}
          {Object.entries(w.relations).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </SelectField>
      )}
    </>
  )

  return (
    <Dialog
      title={w.pairBirth}
      text={restarts ? `${w.pairBirthText} ${w.restarts}` : w.pairBirthText}
      cross={w.cancel}
      onClose={onClose}
      actions={
        <>
          <Button type="submit" form={formId}>
            {correcting ? w.save : w.startPair}
          </Button>
          <Button kind="second" onClick={onClose}>
            {w.cancel}
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.form} onSubmit={submit}>
        {people.map((person, at) => (
          <fieldset key={at} className={styles.person}>
            <legend className={site.h3}>{at === 0 ? w.you : w.other}</legend>
            {at === 0 && folded ? (
              <div className={styles.folded}>
                <p>{w.born(person.name, dayWords(person.birth.birthDate, locale))}</p>
                <Button kind="quiet" compact onClick={() => setFolded(false)}>
                  {w.change}
                </Button>
              </div>
            ) : (
              fields(person, at)
            )}
            <Problem>{problem?.at === at ? problem.words : null}</Problem>
          </fieldset>
        ))}
      </form>
    </Dialog>
  )
}

const isSame = (person: Draft, one: SavedPerson) =>
  person.name === one.name && person.birth.birthDate === one.birth.birthDate

const isComplete = ({ name, birth }: Draft) =>
  Boolean(name.trim() && birth.birthDate && birth.gender) && !cityLeftOpen(birth)

/** The visitor, as far as this device knows them, and somebody new. */
function newPair(): Draft[] {
  const mine = getStoredBirthInfo()
  const before = getLatestPair()?.persons[0]
  const me: Draft = mine
    ? { name: mine.name ?? '', relation: '', birth: draftOf(mine) }
    : before
      ? toDraft({
          ...before,
          city: before.cityQuery,
          latitude: before.lat,
          longitude: before.lon,
        })
      : { name: '', relation: '', birth: EMPTY_BIRTH }
  return [me, { name: '', relation: 'lover', birth: EMPTY_BIRTH }]
}

type Kept = Omit<PairPerson, 'latitude' | 'longitude'> & {
  latitude?: number | null
  longitude?: number | null
}

const toDraft = (one: Kept): Draft => ({
  name: one.name,
  relation: (one.relation as Relation | undefined) ?? '',
  birth: draftOf({
    ...one,
    birthDate: one.date,
    birthTime: one.time,
    birthTimeUnknown: one.timeUnknown,
  }),
})

const pickedFrom = ({ id, name, relation, birth }: SavedPerson): Partial<Draft> => ({
  from: id,
  name,
  birth,
  ...(relation && { relation }),
})

function toPerson({ name, relation, birth }: Draft): PairPerson {
  const { birthDate, birthTime, timeUnknown, gender, city, latitude, longitude, timeZone } = birth
  return {
    name: name.trim(),
    date: birthDate,
    time: birthTime || '00:00',
    // Left empty is not known, whether the box is ticked or not. '00:00' that was typed is midnight.
    timeUnknown: isBirthTimeUnknown(birthTime, timeUnknown),
    city: city.trim(),
    latitude: latitude ?? undefined,
    longitude: longitude ?? undefined,
    // Kept with the birthday, or that of the city, or that of this device.
    timeZone: resolveBirthTimezoneOnDevice(
      { timezone: timeZone, latitude, longitude },
      getUserTimezone()
    ),
    relation: relation || undefined,
    // Which way the 10-year cycles run depends on it, so it must never be missing.
    gender: gender === 'female' ? 'F' : 'M',
  }
}
