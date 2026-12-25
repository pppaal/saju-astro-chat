'use client'

import { useEffect, useRef } from 'react'
import { signOut } from 'next-auth/react'
import { Button } from '@/components/site/Button'
import { clearClientCacheAndSignOut } from '@/lib/auth/clearClientCache'
import { useHome } from './HomeFace'
import styles from './home.module.css'
import { HOME_WORDS } from './words'

/** The line right under the bands: what needs a sign-in, or whose birthday this is and how to change it. */
export function HomeSay() {
  const { locale, signedIn, removed, change, remove } = useHome()
  const w = HOME_WORDS[locale]
  const gone = useRef<HTMLParagraphElement>(null)
  // The button that was pressed is not there any more. The answer takes its place for keyboard and reader.
  useEffect(() => {
    if (removed) gone.current?.focus()
  }, [removed])

  return (
    <div className={styles.say}>
      <div data-f="new">
        {removed ? (
          <p ref={gone} role="status" tabIndex={-1}>
            {w.removed}
          </p>
        ) : (
          !signedIn && <p>{w.signIn}</p>
        )}
      </div>
      <div data-f="back">
        <p>{signedIn ? w.inAccount : w.onDevice}</p>
        <div className={styles.sayButtons}>
          <Button kind="quiet" compact onClick={change}>
            {w.change}
          </Button>
          {signedIn ? (
            <Button
              kind="quiet"
              compact
              onClick={() => void clearClientCacheAndSignOut(() => signOut({ callbackUrl: '/' }))}
            >
              {w.signOut}
            </Button>
          ) : (
            <Button kind="quiet" compact onClick={remove}>
              {w.remove}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
