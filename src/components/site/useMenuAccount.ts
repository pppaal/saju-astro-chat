'use client'

import { useCallback, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { signOut, useSession } from 'next-auth/react'
import { clearClientCacheAndSignOut } from '@/lib/auth/clearClientCache'
import { SITE_LINKS, type SiteLink } from './links'

export interface MenuAccount {
  isAuthed: boolean
  /** Name for "signed in as". null for a visitor. */
  userName: string | null
  /** The sign-in panel is folded until the visitor asks for it. */
  loginPanelOpen: boolean
  openLoginPanel: () => void
  /** Links for the account group, in order. */
  accountLinks: readonly SiteLink[]
  /** Closes the menu, clears this device's caches, then signs out. */
  signOutNow: () => void
}

/**
 * What every menu needs to know about the visitor: name, sign-in panel, account links, sign-out.
 * Shared by SiteMenu and the old MenuDrawerPanel, so the rules exist once.
 */
export function useMenuAccount(open: boolean, onClose: () => void): MenuAccount {
  const [loginPanelOpen, setLoginPanelOpen] = useState(false)
  const [profileName, setProfileName] = useState<string | null>(null)
  const { data: session, status } = useSession()
  const pathname = usePathname()
  const isAuthed = status === 'authenticated'
  const userName =
    profileName || session?.user?.name || session?.user?.email || (isAuthed ? 'Account' : null)

  useEffect(() => {
    if (!open) setLoginPanelOpen(false)
  }, [open])

  // session.user.name comes from the sign-in provider and does not change when the person edits
  // their name in the profile, so ask for the current one each time the menu opens.
  useEffect(() => {
    if (!isAuthed) {
      setProfileName(null)
      return
    }
    if (!open) return
    let cancelled = false
    fetch('/api/me/profile', {
      credentials: 'include',
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return
        const name = (data?.user?.name as string | undefined) || (data?.name as string | undefined)
        if (name && name.trim()) setProfileName(name.trim())
      })
      .catch(() => {
        /* keep session.user.name */
      })
    return () => {
      cancelled = true
    }
  }, [isAuthed, open])

  const openLoginPanel = useCallback(() => setLoginPanelOpen(true), [])

  const signOutNow = useCallback(() => {
    onClose()
    // Purge service worker caches first, so the next person on a shared device
    // can't see this person's data.
    void clearClientCacheAndSignOut(() => signOut({ callbackUrl: '/' }))
  }, [onClose])

  const inTarot = pathname?.startsWith('/tarot') ?? false
  const accountLinks: readonly SiteLink[] =
    isAuthed && inTarot
      ? [SITE_LINKS.account, SITE_LINKS.tarotHistory, SITE_LINKS.credits]
      : [SITE_LINKS.account, SITE_LINKS.credits]

  return { isAuthed, userName, loginPanelOpen, openLoginPanel, accountLinks, signOutNow }
}
