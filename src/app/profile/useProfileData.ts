'use client'

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { logger } from '@/lib/logger'
import type {
  CreditsResponse,
  MeProfile,
  PurchaseRow,
  ReferralResponse,
  SavedPerson,
} from './components/profileShared'

/** undefined: on its way. null: we couldn't get it. */
export type Part<T> = T | null | undefined

type Answer = Record<string, unknown>

/** Most of our routes wrap what they say in { data }. /api/me/profile doesn't. */
async function ask(url: string): Promise<Answer | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const json = await res.json()
    const answer = json?.data || json
    return answer && typeof answer === 'object' ? (answer as Answer) : null
  } catch (err) {
    logger.warn(`[profile] ${url} failed`, err)
    return null
  }
}

/** Asks once. When that fails, what was there before stays. */
function usePart<T>(
  url: string,
  read: (answer: Answer) => T | undefined
): [Part<T>, () => Promise<void>, Dispatch<SetStateAction<Part<T>>>] {
  const [part, setPart] = useState<Part<T>>()
  const load = useCallback(async () => {
    const answer = await ask(url)
    const got = answer ? read(answer) : undefined
    setPart((before) => got ?? before ?? null)
  }, [url, read])
  return [part, load, setPart]
}

const readProfile = (a: Answer) => (a.user as MeProfile | undefined) ?? undefined
const readPeople = (a: Answer) => (Array.isArray(a.people) ? (a.people as SavedPerson[]) : [])
const readCredits = (a: Answer) => ('plan' in a ? (a as unknown as CreditsResponse) : undefined)
const readPurchases = (a: Answer) => ('purchases' in a ? (a.purchases as PurchaseRow[]) : undefined)
const readReferral = (a: Answer) =>
  'referralCode' in a ? (a as unknown as ReferralResponse) : undefined

/** Everything on the profile page. Each part arrives on its own, so a slow one holds nobody up. */
export function useProfileData() {
  const [profile, loadProfile, setProfile] = usePart('/api/me/profile', readProfile)
  const [people, loadPeople, setPeople] = usePart('/api/me/circle', readPeople)
  const [credits, loadCredits, setCredits] = usePart('/api/me/credits', readCredits)
  const [purchases, loadPurchases, setPurchases] = usePart('/api/me/purchases', readPurchases)
  const [referral, loadReferral, setReferral] = usePart('/api/referral/me', readReferral)

  const loadAll = useCallback(() => {
    void loadProfile()
    void loadPeople()
    void loadCredits()
    void loadPurchases()
    void loadReferral()
  }, [loadProfile, loadPeople, loadCredits, loadPurchases, loadReferral])

  useEffect(() => {
    loadAll()
    // The server needs half a second to open its list of cities the first time. Before anybody types.
    fetch('/api/cities?q=a&limit=1').catch(() => undefined)
  }, [loadAll])

  /** For the parts that failed. The others stay as they are while we ask again. */
  const tryAgain = useCallback(() => {
    setProfile((before) => before ?? undefined)
    setPeople((before) => before ?? undefined)
    setCredits((before) => before ?? undefined)
    setPurchases((before) => before ?? undefined)
    setReferral((before) => before ?? undefined)
    loadAll()
  }, [setProfile, setPeople, setCredits, setPurchases, setReferral, loadAll])

  const changeProfile = useCallback(
    (patch: Partial<MeProfile>) => setProfile((before) => before && { ...before, ...patch }),
    [setProfile]
  )

  return {
    profile,
    people,
    credits,
    purchases,
    referral,
    tryAgain,
    /** After a save: what was saved, at once, and then the server's list once more. */
    birthSaved: useCallback(
      (saved: Partial<MeProfile>) => {
        changeProfile(saved)
        void loadProfile()
      },
      [changeProfile, loadProfile]
    ),
    personAdded: useCallback(
      (person?: SavedPerson) => {
        if (person) setPeople((before) => before && [...before, person])
        void loadPeople()
      },
      [setPeople, loadPeople]
    ),
    /** After a refund: what is left, and what was bought. */
    loadMoney: useCallback(
      () => Promise.all([loadPurchases(), loadCredits()]).then(() => undefined),
      [loadPurchases, loadCredits]
    ),
    changeProfile,
    removePerson: useCallback(
      (id: string) => setPeople((before) => before && before.filter((person) => person.id !== id)),
      [setPeople]
    ),
  }
}
