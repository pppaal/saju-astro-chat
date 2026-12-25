'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSession } from 'next-auth/react'
import {
  buildReportBirthQuery,
  getStoredBirthInfo,
  normGender,
  saveBirthInfo,
  timeToState,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { Button, buttonLook } from '@/components/site/Button'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { Loading } from '@/components/site/Loading'
import { logger } from '@/lib/logger'
import {
  birthInfoFromQuery,
  birthRouteFailedRecently,
  clearBirthRouteFailure,
  sameBirthQuery,
} from '../birthRouteFailure'
import { BirthFields, EMPTY_BIRTH, type BirthDraft } from './BirthFields'
import styles from './birthStart.module.css'
import { storedCity } from './cityName'
import { START_WORDS } from './words'

/** As /api/me/profile and /api/me/circle write down a birthday. */
interface SavedBirth {
  id?: string
  name?: string | null
  birthDate?: string | null
  birthTime?: string | null
  birthTimeUnknown?: boolean | null
  gender?: string | null
  birthCity?: string | null
  latitude?: number | null
  longitude?: number | null
  tzId?: string | null
}

/** A birthday for the form. An older account may not know the gender. */
type FormBirth = Omit<StoredBirthInfo, 'gender'> & { gender: BirthDraft['gender'] }

const birthOf = (saved: SavedBirth): FormBirth | null => {
  if (!saved.birthDate) return null
  const { birthTime, timeUnknown } = timeToState(saved.birthTime, saved.birthTimeUnknown)
  return {
    name: saved.name ?? undefined,
    birthDate: saved.birthDate,
    birthTime: timeUnknown ? '00:00' : birthTime,
    birthTimeUnknown: timeUnknown,
    gender: normGender(saved.gender),
    city: saved.birthCity ?? undefined,
    latitude: saved.latitude ?? undefined,
    longitude: saved.longitude ?? undefined,
    timeZone: saved.tzId ?? undefined,
    savedAt: '',
  }
}

/** The same, when it is complete enough for a page. */
const infoOf = (saved: SavedBirth): StoredBirthInfo | null => {
  const birth = birthOf(saved)
  return birth?.gender ? { ...birth, gender: birth.gender } : null
}

const draftOf = (info: FormBirth): BirthDraft => ({
  birthDate: info.birthDate,
  ...timeToState(info.birthTime, info.birthTimeUnknown),
  gender: normGender(info.gender),
  city: storedCity(info.city, typeof info.latitude === 'number'),
  latitude: info.latitude ?? null,
  longitude: info.longitude ?? null,
  timeZone: info.timeZone ?? null,
})

const answerOf = async (path: string) => {
  const response = await fetch(path)
  return response.ok ? response.json() : null
}

/** What somebody signed in has kept with us: their account (undefined: no answer) and their people. */
async function savedBirths(): Promise<{ account?: SavedBirth; people: Person[] }> {
  const [profile, circle] = await Promise.all([
    answerOf('/api/me/profile'),
    answerOf('/api/me/circle?limit=50'),
  ])
  const people: SavedBirth[] = circle?.data?.people ?? []
  return {
    account: profile?.user ?? undefined,
    people: people.flatMap((person) => {
      const info = infoOf(person)
      return info && person.id && person.name ? [{ id: person.id, name: person.name, info }] : []
    }),
  }
}

interface Person {
  id: string
  name: string
  info: StoredBirthInfo
}

export interface BirthStartProps {
  /** The page that needs a birthday, for example '/integrated-report'. */
  base: string
  locale: SiteLocale
  /** On the button: what comes next. */
  button: string
}

/**
 * The form of a page that needs a birthday. Whoever has one on this device goes straight on, unless
 * they came to correct it, or the page couldn't be made with it a moment ago.
 */
export function BirthStart({ base, locale, button }: BirthStartProps) {
  const w = START_WORDS[locale]
  const router = useRouter()
  const address = useSearchParams()?.toString() ?? ''
  const { status } = useSession()
  const [birth, setBirth] = useState(EMPTY_BIRTH)
  const [name, setName] = useState('')
  const [people, setPeople] = useState<Person[]>([])
  const [notice, setNotice] = useState<'failed' | 'link' | null>(null)
  /** 'back': known on this device, the form isn't needed. 'sent': the form was filled in. */
  const [leaving, setLeaving] = useState<'back' | 'sent' | null>(null)
  /** The address holds a birthday to correct. It can be a friend's. */
  const [shown, setShown] = useState(false)
  /** The visitor's own birthday, on this device and in the account (undefined: no answer yet). */
  const [kept, setKept] = useState<StoredBirthInfo | null>(null)
  const [account, setAccount] = useState<SavedBirth>()
  /** The form was filled in with what the account holds. */
  const [fromAccount, setFromAccount] = useState(false)
  const touched = useRef(false)
  const left = useRef('')
  // The account may answer much later than the address was read.
  const shownNow = useRef(false)

  const fill = (info: FormBirth) => {
    setBirth(draftOf(info))
    setName(info.name ?? '')
  }

  const isShown = (info: StoredBirthInfo | null) =>
    info !== null && sameBirthQuery(address, buildReportBirthQuery(info, locale))
  // A birthday from the address is the visitor's own only when we know it as theirs. Anybody else's
  // is looked at and never kept.
  const own = !shown || isShown(kept) || isShown(account ? infoOf(account) : null)
  // Nothing goes over a birthday of the account that the visitor hasn't seen here.
  const inProfile =
    status !== 'unauthenticated' &&
    own &&
    (shown || kept !== null || fromAccount || (account !== undefined && !account.birthDate))

  useEffect(() => {
    const mine = getStoredBirthInfo()
    const target = mine ? buildReportBirthQuery(mine, locale) : ''
    const editing = new URLSearchParams(address).has('edit')
    const toCorrect = editing ? birthInfoFromQuery(address) : null
    setKept(mine)
    setShown(toCorrect !== null)
    shownNow.current = toCorrect !== null
    if (mine && !editing) {
      if (birthRouteFailedRecently(base, target)) setNotice('failed')
      else if (sameBirthQuery(address, target)) setNotice('link')
      else {
        setLeaving('back')
        // On its way already: the address changes when the page is there.
        if (left.current !== target) router.replace(`${base}?${target}`)
        left.current = target
        return
      }
    }
    setLeaving(null)
    const known = toCorrect ?? mine
    if (known) fill(known)
    // Only on arrival and when the address changes; the rest stays the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address])

  useEffect(() => {
    if (status !== 'authenticated') return
    let gone = false
    savedBirths()
      .then((saved) => {
        if (gone) return
        setPeople(saved.people)
        setAccount(saved.account)
        const mine = saved.account && birthOf(saved.account)
        // On a new device: what we already know doesn't have to be typed again.
        if (mine && !touched.current && !shownNow.current && !getStoredBirthInfo()) {
          fill(mine)
          setFromAccount(true)
        }
      })
      .catch((error) => logger.warn('[BirthStart] saved birthdays not loaded', error))
    return () => {
      gone = true
    }
  }, [status])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!birth.gender) return
    setLeaving('sent')
    clearBirthRouteFailure()
    const city = birth.city.trim()
    // A place without its city would outlive the words it belongs to.
    const placed = <T,>(value: T | null) => (city && value !== null ? value : undefined)
    const info = {
      name: name.trim() || undefined,
      birthDate: birth.birthDate,
      birthTime: birth.timeUnknown ? '00:00' : birth.birthTime,
      birthTimeUnknown: birth.timeUnknown,
      gender: birth.gender,
      city: city || undefined,
      latitude: placed(birth.latitude),
      longitude: placed(birth.longitude),
      timeZone: placed(birth.timeZone),
    }
    if (own) {
      saveBirthInfo(info)
      if (inProfile) {
        // The counselor reads the birthday from the account. This page goes on without it.
        await fetch('/api/me/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(info.name ? { name: info.name } : {}),
            birthDate: info.birthDate,
            birthTime: info.birthTimeUnknown ? null : info.birthTime,
            birthTimeUnknown: info.birthTimeUnknown,
            gender: info.gender,
            birthCity: info.city ?? null,
            latitude: info.latitude ?? null,
            longitude: info.longitude ?? null,
            tzId: info.timeZone ?? null,
          }),
        }).catch(() => undefined)
      }
    }
    router.replace(`${base}?${buildReportBirthQuery({ ...info, savedAt: '' }, locale)}`)
  }

  return (
    <div className={styles.start} data-leaving={leaving === 'back' || undefined}>
      {leaving === 'back' && <Loading locale={locale} label={w.opening} />}
      {notice && (
        <p role="status" className={styles.notice}>
          {w[notice]}
        </p>
      )}
      <form onSubmit={(event) => void submit(event)} onChange={() => (touched.current = true)}>
        <BirthFields
          locale={locale}
          value={birth}
          onChange={(patch) => setBirth((before) => ({ ...before, ...patch }))}
          own
          required
        />
        <TextField
          label={w.name}
          hint={w.nameNote}
          value={name}
          maxLength={64}
          autoComplete="name"
          onChange={(event) => setName(event.target.value)}
        />
        <div>
          <Button type="submit" wide busy={leaving === 'sent'} busyLabel={w.opening}>
            {button}
          </Button>
          <p className={styles.note}>
            {w.soon}{' '}
            {!own ? w.notKept : status === 'authenticated' && inProfile ? w.keptInProfile : w.kept}
          </p>
        </div>
      </form>
      {people.length > 0 && (
        <div className={styles.people}>
          <p>{w.people}</p>
          <ul>
            {people.map((person) => (
              <li key={person.id}>
                {/* No prefetch: the address holds a birthday. */}
                <Link
                  href={`${base}?${buildReportBirthQuery(person.info, locale)}`}
                  prefetch={false}
                  className={buttonLook({ kind: 'second', compact: true })}
                >
                  {person.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
