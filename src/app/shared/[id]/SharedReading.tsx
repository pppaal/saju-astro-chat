'use client'

import { useEffect, useState } from 'react'
import { ERROR_WORDS } from '@/components/site/errorWords'
import { Notice } from '@/components/site/Notice'
import { PageLoading } from '@/components/site/PageLoading'
import { SitePage } from '@/components/site/SitePage'
import { useI18n } from '@/i18n/I18nProvider'
import { Reading, type Shared } from './Reading'
import { SHARED_WORDS, type SharedProblem } from './words'

async function loadShared(id: string): Promise<Shared | SharedProblem> {
  try {
    const res = await fetch(`/api/share/${id}`)
    if (res.ok) return (await res.json()) as Shared
    if (res.status === 429) return 'tooMany'
    return res.status >= 500 ? 'failed' : 'gone'
  } catch {
    return 'failed'
  }
}

interface SharedReadingProps {
  id: string
  /** null: the server couldn't look. */
  first: SharedProblem | null
}

/** When the page came without the reading: the browser asks for it, and says what is wrong if there is none. */
export function SharedReading({ id, first }: SharedReadingProps) {
  const locale = useI18n().locale === 'ko' ? 'ko' : 'en'
  const [shared, setShared] = useState<Shared | SharedProblem | null>(first)
  const [trying, setTrying] = useState(false)

  useEffect(() => {
    void loadShared(id).then(setShared)
  }, [id])

  const load = async () => {
    setTrying(true)
    setShared(await loadShared(id))
    setTrying(false)
  }

  if (!shared) return <PageLoading width="text" />
  if (typeof shared === 'object') return <Reading locale={locale} shared={shared} />

  const w = SHARED_WORDS[locale]
  const { again, trying: busyLabel, home } = ERROR_WORDS[locale]
  const goHome = { label: home, href: '/' }
  return (
    <SitePage locale={locale}>
      <Notice
        as="h1"
        kind={shared === 'gone' ? 'expired' : 'error'}
        locale={locale}
        {...w.problems[shared]}
        actions={
          shared === 'gone'
            ? [{ label: w.free, href: '/free' }, goHome]
            : [{ label: again, onClick: () => void load(), busy: trying, busyLabel }, goHome]
        }
      />
    </SitePage>
  )
}
