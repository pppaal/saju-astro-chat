'use client'

import { useEffect, useState } from 'react'
import { ERROR_WORDS } from '@/components/site/errorWords'
import { PlainScreen } from '@/components/site/PlainScreen'
import { useStaleChunkReload } from '@/hooks/useStaleChunkReload'
import { cookieLocale } from '@/i18n/cookieLocale'
import { logger } from '@/lib/logger'

/**
 * The very last screen: the root layout itself broke. It takes the place of the whole document, so
 * no style, script or provider of the app can be counted on (PlainScreen brings its own).
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const reloading = useStaleChunkReload(error)
  // English first, as on the server; the cookie is read once the screen is there.
  const [locale, setLocale] = useState<'en' | 'ko'>('en')
  useEffect(() => setLocale(cookieLocale()), [])

  useEffect(() => {
    logger.error('Global error:', {
      message: error.message,
      digest: error.digest,
      stack: error.stack,
    })
  }, [error])

  return (
    <html lang={locale}>
      <head>
        <title>{`${ERROR_WORDS[locale].title} | DestinyPal`}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body style={{ margin: 0 }}>
        <main>{!reloading && <PlainScreen locale={locale} code={error.digest} />}</main>
      </body>
    </html>
  )
}
