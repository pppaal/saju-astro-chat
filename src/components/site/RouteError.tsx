'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useStaleChunkReload } from '@/hooks/useStaleChunkReload'
import { useI18n } from '@/i18n/I18nProvider'
import { logger } from '@/lib/logger'
import { ERROR_WORDS, type ErrorWords } from './errorWords'
import type { SiteLocale } from './links'
import { NoticePage } from './NoticePage'

/** Asks the server for the page once more, then shows it again. reset() alone would show the same failed answer. */
export function useRetry(reset: () => void): { retry: () => void; trying: boolean } {
  const router = useRouter()
  const [trying, startTransition] = useTransition()
  const retry = () =>
    startTransition(() => {
      router.refresh()
      reset()
    })
  return { retry, trying }
}

export interface RouteErrorProps {
  error: Error & { digest?: string }
  reset: () => void
  /** The first words of the log line, so crashes can be told apart by page. */
  log: string
  /** What this page knows better than the general words. */
  words?: Record<SiteLocale, Partial<ErrorWords>>
}

/** The whole content of an error.tsx: log, reload once after a new release, say what happened, try again. */
export function RouteError({ error, reset, log, words }: RouteErrorProps) {
  const reloading = useStaleChunkReload(error)
  const { locale } = useI18n()
  const { retry, trying } = useRetry(reset)
  // As it was when the page broke: a crash without a connection is not "on us".
  const [offline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false)

  useEffect(() => {
    logger.error(log, { message: error.message, digest: error.digest, stack: error.stack })
  }, [error, log])

  // The page is about to load again by itself: show nothing instead of a flash.
  if (reloading) return <div aria-hidden="true" style={{ minHeight: '100svh' }} />

  const w = ERROR_WORDS[locale]
  return (
    <NoticePage
      kind={offline ? 'offline' : 'error'}
      locale={locale}
      title={offline ? w.offline.title : (words?.[locale].title ?? w.title)}
      text={offline ? w.offline.text : (words?.[locale].text ?? w.text)}
      code={error.digest}
      actions={[
        { label: w.again, onClick: retry, busy: trying, busyLabel: w.trying },
        { label: w.home, href: '/' },
      ]}
    />
  )
}
