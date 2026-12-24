'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import { drawSharePicture, SHARE_SIZE } from '@/lib/destiny/twoReports/sharePicture'
import type { SharePicture } from '@/lib/destiny/twoReports/types'
import { logger } from '@/lib/logger'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { withShareUtm } from '@/lib/share/shareUtm'
import { shareBrandDomain } from '@/lib/share/storyBrand'
import css from './report.module.css'
import { REPORT_WORDS } from './words'

interface Drawn {
  file: File
  url: string
}

const canSend = (file: File) =>
  typeof navigator.share === 'function' &&
  typeof navigator.canShare === 'function' &&
  navigator.canShare({ files: [file] })

/** Shows the picture before it goes out: the reader sees that nothing of theirs is on it. */
export default function ShareWindow({
  share,
  locale,
  onClose,
}: {
  share: InLanguage<SharePicture>
  locale: SiteLocale
  onClose: () => void
}) {
  const w = REPORT_WORDS[locale].share
  const [drawn, setDrawn] = useState<Drawn | 'failed' | null>(null)
  const [said, setSaid] = useState<string | null>(null)
  const serif = useRef<HTMLSpanElement>(null)
  const sans = useRef<HTMLDivElement>(null)
  const message = (address: string) => `${share.message}\n${address}`
  const sent = message(`${window.location.origin}${withShareUtm('/2027', 'report')}`)

  useEffect(() => {
    if (!serif.current || !sans.current) return
    let gone = false
    let url = ''
    drawSharePicture(
      share.art,
      { line: share.line, site: shareBrandDomain() },
      { serif: serif.current, sans: sans.current }
    ).then(
      (blob) => {
        if (gone) return
        url = URL.createObjectURL(blob)
        setDrawn({ url, file: new File([blob], 'who-is-this.png', { type: 'image/png' }) })
      },
      (error: unknown) => {
        logger.warn('[two-reports] picture not drawn', {
          err: error instanceof Error ? error.message : 'unknown',
        })
        if (!gone) setDrawn('failed')
      }
    )
    return () => {
      gone = true
      URL.revokeObjectURL(url)
    }
  }, [share])

  const picture = drawn === 'failed' ? null : drawn
  const save = (from: Drawn) => {
    const link = document.createElement('a')
    link.href = from.url
    link.download = from.file.name
    link.click()
    trackFunnel('year.card_saved')
    setSaid(w.saved)
  }
  const send = async (from: Drawn) => {
    try {
      await navigator.share({ files: [from.file], text: sent })
      trackFunnel('year.card_saved')
      onClose()
    } catch (error) {
      // AbortError: the reader closed the phone's own window.
      if (!(error instanceof Error && error.name === 'AbortError')) save(from)
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sent)
      setSaid(w.copied)
    } catch {
      setSaid(w.notCopied)
    }
  }
  const sheet = !!picture && canSend(picture.file)

  return (
    <Dialog
      title={w.title}
      cross={w.close}
      onClose={onClose}
      actions={
        <>
          {drawn !== 'failed' && (
            <Button
              wide
              busy={!picture}
              busyLabel={w.drawing}
              onClick={() => picture && (sheet ? void send(picture) : save(picture))}
            >
              {sheet ? w.send : w.save}
            </Button>
          )}
          <Button kind={drawn === 'failed' ? 'main' : 'second'} wide onClick={() => void copy()}>
            {w.copy}
          </Button>
        </>
      }
    >
      <div ref={sans} className={css.outgoing}>
        <span ref={serif} hidden />
        <div style={{ aspectRatio: `${SHARE_SIZE.width} / ${SHARE_SIZE.height}` }}>
          {picture ? (
            // eslint-disable-next-line @next/next/no-img-element -- drawn here a moment ago
            <img src={picture.url} alt={`${share.art.alt} ${share.line}`} {...SHARE_SIZE} />
          ) : (
            <p>{drawn ? w.failed : w.drawing}</p>
          )}
        </div>
        <p>{w.note}</p>
        <p className={css.message}>{message(`${shareBrandDomain()}/2027`)}</p>
        <p role="status">{said}</p>
      </div>
    </Dialog>
  )
}
