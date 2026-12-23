'use client'

import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { getStoredBirthInfo, normGender, timeToState } from '@/app/(main)/birthInfoStorage'
import type { BirthDraft } from '@/components/birth/paper/BirthFields'
import { SelectField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { localizeStoredCity } from '@/lib/cities/formatter'
import type { Relation } from '@/lib/compatibility/relationTypes'
import { logger } from '@/lib/logger'
import { CHAT_WORDS } from './words'

/** A birthday as this device, the account, a chat or an old pair keeps it. */
export interface KeptBirth {
  name?: string | null
  /** 1991-03-04 */
  birthDate?: string | null
  /** 14:35. '00:00' is midnight only when birthTimeUnknown says false. */
  birthTime?: string | null
  birthTimeUnknown?: boolean | null
  gender?: string | null
  city?: string | null
  latitude?: number | null
  longitude?: number | null
  timeZone?: string | null
}

/** A birthday as the fields of a form hold it. */
export function draftOf(kept: KeptBirth, locale: SiteLocale): BirthDraft {
  const { birthTime, timeUnknown } = timeToState(kept.birthTime, kept.birthTimeUnknown)
  return {
    birthDate: kept.birthDate ?? '',
    birthTime,
    // Somebody who hasn't told us anything yet isn't somebody who doesn't know the time.
    timeUnknown: timeUnknown && Boolean(kept.birthDate),
    // Never guessed: which way the 10-year cycles run depends on it.
    gender: normGender(kept.gender),
    city: localizeStoredCity(kept.city, locale),
    latitude: kept.latitude ?? null,
    longitude: kept.longitude ?? null,
    timeZone: kept.timeZone ?? null,
  }
}

/** A city was typed but not picked from the list, so it has no place on the map and no time zone. */
export const cityLeftOpen = ({ city, latitude }: BirthDraft) =>
  city.trim() !== '' && latitude === null

export interface SavedPerson {
  /** 'me' for the visitor. */
  id: string
  name: string
  /** Who somebody from the profile is to the visitor. */
  relation?: Relation
  birth: BirthDraft
}

const ME = 'me'

/** The profile has fewer words for it than the couple chat, and calls the first one 'partner'. */
const relationOf = (word?: string | null): Relation => {
  const same: Relation[] = ['lover', 'spouse', 'family', 'sibling', 'friend', 'colleague']
  return word === 'partner' ? 'lover' : (same.find((one) => one === word) ?? 'other')
}

/** What the account said last. A form shows it at once, and asks again. */
let heard: SavedPerson[] | null = null

/**
 * Whose birthdays this visitor has saved: first their own, then the people in their profile. The one
 * on this device is there at once; somebody without an account has no other.
 */
export function useSavedPeople(locale: SiteLocale, wanted = true): SavedPerson[] {
  const signedIn = useSession().status === 'authenticated'
  const [people, setPeople] = useState(() =>
    wanted ? (signedIn && heard) || onThisDevice(locale) : []
  )

  useEffect(() => {
    if (!signedIn || !wanted) return
    let left = false
    void askAccount(locale).then((all) => {
      if (!left) setPeople(all)
    })
    return () => {
      left = true
    }
  }, [signedIn, wanted, locale])

  return people
}

/**
 * For somebody with an account, before a form opens: a list that came in later would push the fields
 * down under a finger. It waits for a second at most.
 */
export const savedPeopleReady = async (locale: SiteLocale): Promise<void> => {
  if (!heard) await Promise.race([askAccount(locale), new Promise((go) => setTimeout(go, 1000))])
}

async function askAccount(locale: SiteLocale): Promise<SavedPerson[]> {
  const [profile, circle] = await Promise.all([
    ask('/api/me/profile'),
    ask('/api/me/circle?limit=50'),
  ])
  const me = (profile as { user?: AccountBirth } | null)?.user
  const others = (circle as { data?: { people?: CircleRow[] } } | null)?.data?.people
  heard = [
    ...(me?.birthDate ? [saved(ME, me, locale)] : onThisDevice(locale)),
    ...(Array.isArray(others) ? others : [])
      .filter((one) => one?.name)
      .map((one) => ({
        ...saved(String(one.id), one, locale),
        relation: relationOf(one.relation),
      })),
  ]
  return heard
}

/** How the account calls the same things. */
interface AccountBirth extends Omit<KeptBirth, 'city' | 'timeZone'> {
  birthCity?: string | null
  tzId?: string | null
}

type CircleRow = AccountBirth & { id: string; relation?: string | null }

const saved = (id: string, row: AccountBirth, locale: SiteLocale): SavedPerson => ({
  id,
  name: row.name ?? '',
  birth: draftOf({ ...row, city: row.birthCity, timeZone: row.tzId }, locale),
})

function onThisDevice(locale: SiteLocale): SavedPerson[] {
  const mine = getStoredBirthInfo()
  return mine ? [{ id: ME, name: mine.name ?? '', birth: draftOf(mine, locale) }] : []
}

/** null when it can't be had. The form works without. */
async function ask(url: string): Promise<unknown> {
  try {
    const response = await fetch(url)
    return response.ok ? await response.json() : null
  } catch (error) {
    logger.warn('[chat] saved people not loaded', { url, error })
    return null
  }
}

/** Fills a form with somebody who was saved before. Nothing when nobody was. */
export function SavedPeople({
  locale,
  people,
  onPick,
}: {
  locale: SiteLocale
  people: readonly SavedPerson[]
  onPick: (person: SavedPerson) => void
}) {
  const w = CHAT_WORDS[locale]
  if (people.length === 0) return null
  return (
    <SelectField
      label={w.saved}
      defaultValue=""
      onChange={(event) => {
        const person = people.find(({ id }) => id === event.target.value)
        if (person) onPick(person)
      }}
    >
      <option value="">{w.pickSaved}</option>
      {people.map(({ id, name }) => (
        <option key={id} value={id}>
          {id === ME ? (name ? w.youNamed(name) : w.you) : name}
        </option>
      ))}
    </SelectField>
  )
}
