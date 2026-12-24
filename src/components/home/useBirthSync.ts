'use client'

import { useEffect, useRef } from 'react'
import { useSession } from 'next-auth/react'
import { planBirthSync, type AccountBirth } from '@/app/(main)/birthAccountSync'
import {
  getStoredBirthInfo,
  saveBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'

/**
 * Once somebody is signed in, brings the birthday on this device and the one in the account together.
 * planBirthSync() decides: the account wins if it has one, an empty account gets this device's, complete,
 * so that the calendar and the next device can use it. `onDevice` hears what was written here.
 */
export function useBirthSync(onDevice: (birth: StoredBirthInfo) => void): void {
  const signedIn = useSession().status === 'authenticated'
  const tell = useRef(onDevice)
  useEffect(() => {
    tell.current = onDevice
  })
  useEffect(() => {
    if (!signedIn) return
    let gone = false
    const sync = async () => {
      try {
        const res = await fetch('/api/me/profile', { credentials: 'include' })
        if (!res.ok || gone) return
        const { user } = (await res.json()) as { user?: AccountBirth }
        if (gone) return
        const plan = planBirthSync(user, getStoredBirthInfo())
        if (plan.device) {
          saveBirthInfo(plan.device)
          tell.current(plan.device)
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
