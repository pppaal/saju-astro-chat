'use client'

import { useState } from 'react'
import { Button, type ButtonKind } from '@/components/site/Button'
import { lazyWindow, LoadPageAgain } from '@/components/site/lazyWindow'
import type { SiteLocale } from '@/components/site/links'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { SharePicture } from '@/lib/destiny/twoReports/types'

const ShareWindow = lazyWindow(() => import('./ShareWindow'), LoadPageAgain)

/** "Ask a friend: who is this?" The window is fetched when it first opens. */
export function ShareFace({
  share,
  kind = 'main',
  locale,
  children,
}: {
  share: InLanguage<SharePicture>
  kind?: ButtonKind
  locale: SiteLocale
  children: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button kind={kind} wide={kind === 'main'} onClick={() => setOpen(true)}>
        {children}
      </Button>
      {open && <ShareWindow share={share} locale={locale} onClose={() => setOpen(false)} />}
    </>
  )
}
