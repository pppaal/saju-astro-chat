'use client'

import { useEffect } from 'react'
import { COUPLE_WORDS } from '@/components/compatibility/couple/words'
import { Notice } from '@/components/site/Notice'
import { SitePage } from '@/components/site/SitePage'
import { useStaleChunkReload } from '@/hooks/useStaleChunkReload'
import { useI18n } from '@/i18n/I18nProvider'
import { logger } from '@/lib/logger'

export default function CoupleError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const reloading = useStaleChunkReload(error)
  const { locale } = useI18n()
  const w = COUPLE_WORDS[locale].failed

  useEffect(() => {
    logger.error('[couple] page error', { message: error.message, digest: error.digest })
  }, [error])

  return (
    <SitePage locale={locale} action={null}>
      {!reloading && (
        <Notice
          as="h1"
          kind="error"
          locale={locale}
          title={w.title}
          text={w.text}
          code={error.digest}
          actions={[{ label: w.again, onClick: reset }]}
        />
      )}
    </SitePage>
  )
}
