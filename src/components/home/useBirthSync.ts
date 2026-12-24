'use client'

import { useEffect, useRef } from 'react'
import { useSession } from 'next-auth/react'
import { planBirthSync, type AccountBirth } from '@/app/(main)/birthAccountSync'
import {
  getStoredBirthInfo,
  saveBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { samePersonAsNow } from '@/lib/auth/clearClientCache'

/**
 * Once somebody is signed in, brings the birthday on this device and the one in the account together.
 * planBirthSync() decides: the account wins if it has one, an empty account gets this device's, complete,
 * so that the calendar and the next device can use it. `onAccount` hears the birthday in the account as one
 * line of text ('' without one), `onDevice` what was written here.
 */
export function useBirthSync(
  onDevice: (birth: StoredBirthInfo) => void,
  onAccount: (birth: string) => void
): void {
  const signedIn = useSession().status === 'authenticated'
  const tell = useRef({ onDevice, onAccount })
  useEffect(() => {
    tell.current = { onDevice, onAccount }
  })
  useEffect(() => {
    if (!signedIn) return
    let gone = false
    const samePerson = samePersonAsNow()
    const sync = async () => {
      try {
        const res = await fetch('/api/me/profile', { credentials: 'include' })
        if (!res.ok || gone) return
        const { user } = (await res.json()) as { user?: AccountBirth }
        // "Sign out" may have been pressed since the question went out. Then the device stays empty.
        if (gone || !samePerson()) return
        tell.current.onAccount(birthInWords(user))
        const plan = planBirthSync(user, getStoredBirthInfo())
        if (plan.device) {
          saveBirthInfo(plan.device)
          tell.current.onDevice(plan.device)
        }
        if (!plan.account) return
        await fetch('/api/me/profile', {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(plan.account),
        })
      } catch {
        // No network: the page works without it, and the next visit tries again.
      }
    }
    void sync()
    return () => {
      gone = true
    }
  }, [signedIn])
}

/** Everything of a birthday that changes the calendar, in one line. */
function birthInWords(account: AccountBirth | undefined): string {
  if (!account?.birthDate) return ''
  const { birthDate, birthTime, birthTimeUnknown, gender, latitude, longitude, tzId } = account
  return JSON.stringify([birthDate, birthTime, birthTimeUnknown, gender, latitude, longitude, tzId])
}
