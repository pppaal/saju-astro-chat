'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { getStoredBirthInfo, type StoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { preloadSiteFonts } from '@/components/site/fonts'
import { LoadPageAgain, lazyWindow } from '@/components/site/lazyWindow'
import type { SiteLocale } from '@/components/site/links'
import { clearClientCache, forgetOnThisDevice } from '@/lib/auth/clearClientCache'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { trackFunnelOnce } from '@/lib/metrics/funnelOnce'
import { deviceDay } from './deviceDay'
import { FACE_SCRIPT } from './faceScript'
import styles from './home.module.css'
import { useBirthSync } from './useBirthSync'

/** 'new': we know nothing about the visitor. 'back': we have their birthday, here or in their account. */
export type Face = 'new' | 'back'

const loadBirthWindow = () => import('@/components/counselor/chat/BirthWindow')
const BirthWindow = lazyWindow(loadBirthWindow, LoadPageAgain)

interface HomeState {
  locale: SiteLocale
  face: Face
  signedIn: boolean
  /** The birthday on this device. null on the server, and while it is only in the account. */
  birth: StoredBirthInfo | null
  /** False on the server and in the first render: what the device knows has not been read yet. */
  ready: boolean
  /** The visitor's date. The server's guess at first, then what the device says. */
  day: string
  /** Changes when the birthday in the account does. '' without one. */
  accountStamp: string
  /** "Remove" was pressed and everything is gone. */
  removed: boolean
  change: () => void
  remove: () => void
}

const Home = createContext<HomeState | null>(null)

export function useHome(): HomeState {
  const home = useContext(Home)
  if (!home) throw new Error('useHome outside of HomeFace')
  return home
}

/**
 * Our own addresses only. The browser decides, because it reads more than one spelling as another site:
 * '//other.site', '/\other.site', and the same with a tab or a line break inside.
 */
function ownPath(next: string | null): string | null {
  if (!next?.startsWith('/')) return null
  try {
    const url = new URL(next, window.location.origin)
    return url.origin === window.location.origin ? url.pathname + url.search + url.hash : null
  } catch {
    return null
  }
}

/** The birthday in the account that belongs to the last stamp of the server. */
let told = { stamp: '', birth: '' }

export interface HomeFaceProps {
  locale: SiteLocale
  signedIn: boolean
  /** Stands for the birthday in the account. '' when there is none, or the server could not look. */
  accountStamp: string
  day: string
  nonce?: string
  children: ReactNode
}

/**
 * Decides which of the two faces is seen. Both are in the page. The server chooses first, the small script
 * before the first paint, and from then on only the visitor changes it: they save a birthday, remove it or
 * sign out.
 */
export function HomeFace({
  locale,
  signedIn,
  accountStamp: stamp,
  day: serverDay,
  nonce,
  children,
}: HomeFaceProps) {
  // SitePage asks for the two fonts as well, but from a server component, and that wish reaches the browser
  // only with the scripts. From here it stands at the top of the page, so the words are not drawn twice.
  preloadSiteFonts()
  const [accountStamp, setAccountStamp] = useState(stamp)
  const [face, setFace] = useState<Face>(stamp ? 'back' : 'new')
  const [birth, setBirth] = useState<StoredBirthInfo | null>(null)
  const [ready, setReady] = useState(false)
  const [day, setDay] = useState(serverDay)
  const [removed, setRemoved] = useState(false)
  const [windowOpen, setWindowOpen] = useState(false)

  // The Back button can bring an old page with what the server said then, and the visitor can have signed
  // out in another tab. Then the server is asked again, and what it says now counts.
  const { refresh } = useRouter()
  useEffect(() => setAccountStamp(stamp), [stamp])
  const session = useSession().status
  const wasIn = useRef(false)
  useEffect(() => {
    if (session === 'authenticated') wasIn.current = true
    // Without a network the session looks empty too, and asking would only lose the page.
    else if (session === 'unauthenticated' && wasIn.current && navigator.onLine) {
      wasIn.current = false
      refresh()
    }
  }, [session, refresh])

  // On a shared phone the birthday on the device may be somebody else's. When the account has one, that of
  // the device counts only after the two were compared (useBirthSync).
  const compared = useRef(false)

  const look = useCallback(() => {
    const kept = accountStamp && !compared.current ? null : getStoredBirthInfo()
    setDay(deviceDay())
    setBirth((was) => (JSON.stringify(was) === JSON.stringify(kept) ? was : kept))
    setFace(kept || accountStamp ? 'back' : 'new')
  }, [accountStamp])

  // Before the paint, also when the visitor comes here from another page of ours: the script ran only for
  // a page that came from the server.
  useLayoutEffect(() => {
    look()
    setReady(true)
  }, [look])

  // A new day, and a birthday that was saved or removed on another page or in another tab.
  useEffect(() => {
    const again = () => {
      if (document.visibilityState !== 'hidden') look()
    }
    const minute = window.setInterval(() => setDay(deviceDay()), 60_000)
    window.addEventListener('pageshow', again)
    window.addEventListener('storage', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      window.clearInterval(minute)
      window.removeEventListener('pageshow', again)
      window.removeEventListener('storage', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [look])

  // It fills in the addresses of the links. The face stays as it is.
  useBirthSync(
    useCallback((info) => {
      compared.current = true
      setBirth(info)
    }, []),
    useCallback(
      (account) => {
        const changed = told.stamp === stamp && told.birth !== account
        told = { stamp, birth: account }
        if (stamp && (!account || changed)) refresh()
      },
      [stamp, refresh]
    )
  )

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('openBirth') === '1') setWindowOpen(true)
  }, [])

  useEffect(() => {
    if (ready) trackFunnelOnce(`home_${face}.view`, 'home')
  }, [ready, face])

  const change = useCallback(() => setWindowOpen(true), [])
  const remove = useCallback(() => {
    trackFunnel('home_back.not_you')
    forgetOnThisDevice()
    void clearClientCache()
    setBirth(null)
    setRemoved(true)
    setFace('new')
  }, [])

  const saved = (info: StoredBirthInfo) => {
    setWindowOpen(false)
    setRemoved(false)
    // From here on this birthday counts, also if the account could not be told.
    setAccountStamp('')
    setBirth(info)
    setFace('back')
    const next = ownPath(new URLSearchParams(window.location.search).get('next'))
    if (next) window.location.assign(next)
  }

  const deleted = () => {
    setWindowOpen(false)
    forgetOnThisDevice()
    setAccountStamp('')
    setBirth(null)
    setFace('new')
  }

  const state = useMemo<HomeState>(
    () => ({ locale, face, signedIn, birth, ready, day, accountStamp, removed, change, remove }),
    [locale, face, signedIn, birth, ready, day, accountStamp, removed, change, remove]
  )

  return (
    // The script may have changed data-face before React looks at it.
    <div data-face={face} className={styles.home} suppressHydrationWarning>
      {/* A browser hides the nonce of a script, so in the browser React has to expect an empty one. */}
      <script
        nonce={typeof window === 'undefined' ? nonce : ''}
        dangerouslySetInnerHTML={{ __html: FACE_SCRIPT }}
        suppressHydrationWarning
      />
      <Home.Provider value={state}>{children}</Home.Provider>
      {windowOpen && (
        <BirthWindow
          locale={locale}
          own
          onClose={() => setWindowOpen(false)}
          onSaved={saved}
          onDeleted={deleted}
        />
      )}
    </div>
  )
}
