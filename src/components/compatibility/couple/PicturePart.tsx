'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { drawPicture } from '@/lib/compatibility/couplePicture/draw'
import type { PictureFormat } from '@/lib/compatibility/couplePicture/layout'
import { pictureText } from '@/lib/compatibility/couplePicture/text'
import type { CoupleReport } from '@/lib/compatibility/coupleReport/types'
import { logger } from '@/lib/logger'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { shareBrandDomain } from '@/lib/share/storyBrand'
import { Choices, Tick } from './Choices'
import { hasShareSheet, share } from './outbox'
import css from './report.module.css'
import { COUPLE_WORDS } from './words'

interface Drawn {
  /** Format and words it was drawn from. */
  what: string
  file: File
  /** For the preview. */
  url: string
}

const canShareFile = (file: File) =>
  typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })

/** One picture for a story or a post, drawn on this device. Names only when the visitor says so. */
export function PicturePart({ report, locale }: { report: CoupleReport; locale: SiteLocale }) {
  const w = COUPLE_WORDS[locale].picture
  const [format, setFormat] = useState<PictureFormat>('story')
  const [named, setNamed] = useState(false)
  /** Not before the visitor comes near it: most of the work is wasted otherwise. */
  const [near, setNear] = useState(false)
  const [drawn, setDrawn] = useState<Drawn | null>(null)
  const [failed, setFailed] = useState(false)
  const [sheet, setSheet] = useState(hasShareSheet)
  const place = useRef<HTMLDivElement>(null)
  const serif = useRef<HTMLSpanElement>(null)

  const text = pictureText(report, {
    locale,
    named,
    kicker: w.kicker,
    site: w.site(shareBrandDomain()),
  })
  const askNames = report.form !== 'crush' && report.people.some(({ name }) => name)

  useEffect(() => {
    if (!place.current || near) return
    const watch = new IntersectionObserver(
      ([{ isIntersecting }]) => isIntersecting && setNear(true),
      { rootMargin: '800px' }
    )
    watch.observe(place.current)
    return () => watch.disconnect()
  }, [near])

  const what = JSON.stringify([format, text])
  useEffect(() => {
    if (!near || !place.current || !serif.current) return
    let current = true
    const [kind, words] = JSON.parse(what) as [PictureFormat, typeof text]
    drawPicture(kind, words, { serif: serif.current, sans: place.current }).then(
      (blob) => {
        if (!current) return
        const file = new File([blob], `destinypal-${words.pictures.join('-')}-${kind}.png`, {
          type: 'image/png',
        })
        setDrawn({ what, file, url: URL.createObjectURL(blob) })
        setSheet((now) => now && canShareFile(file))
      },
      (error: unknown) => {
        logger.warn(
          '[couple] picture not drawn',
          error instanceof Error ? error.message : 'unknown'
        )
        if (current) setFailed(true)
      }
    )
    return () => {
      current = false
    }
  }, [near, what])

  // The last picture stays in the frame until the next one is ready.
  useEffect(() => () => URL.revokeObjectURL(drawn?.url ?? ''), [drawn])
  const ready = drawn?.what === what ? drawn : null

  const save = () => {
    if (!ready) return
    const link = document.createElement('a')
    link.href = ready.url
    link.download = ready.file.name
    link.click()
    trackFunnel('compat_free.share_image')
  }

  return (
    <Section title={w.title} lead={w.lead}>
      <span ref={serif} hidden className={css.sentence} />
      <div ref={place} className={css.picture} data-format={format}>
        {failed ? (
          <p role="status">{w.failed}</p>
        ) : (
          <>
            <div>
              {drawn ? (
                // eslint-disable-next-line @next/next/no-img-element -- drawn here, a blob
                <img src={drawn.url} alt={w.alt(text.line)} />
              ) : (
                <p>{w.drawing}</p>
              )}
            </div>
            <div>
              <Choices
                quietLabel
                label={w.title}
                options={[
                  { value: 'story', label: w.story },
                  { value: 'post', label: w.post },
                ]}
                value={format}
                onChange={setFormat}
              />
              {askNames && (
                <Tick checked={named} onChange={setNamed} note={w.namesNote}>
                  {w.names}
                </Tick>
              )}
              {sheet && (
                <Button
                  kind="second"
                  wide
                  disabled={!ready}
                  onClick={async () => {
                    if (!ready) return
                    const done = await share({ files: [ready.file] })
                    if (done === 'shared') trackFunnel('compat_free.share_image')
                    if (done === 'failed') setSheet(false)
                  }}
                >
                  {w.share}
                </Button>
              )}
              <Button
                kind={sheet ? 'quiet' : 'second'}
                wide={!sheet}
                disabled={!ready}
                onClick={save}
              >
                {w.save}
              </Button>
            </div>
          </>
        )}
      </div>
    </Section>
  )
}
