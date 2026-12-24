import { useEffect, useState, type RefObject } from 'react'
import { drawPicture, type AnyPictureText } from '@/lib/compatibility/couplePicture/draw'
import type { PictureFormat } from '@/lib/compatibility/couplePicture/layout'
import { logger } from '@/lib/logger'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { hasShareSheet, share } from './outbox'

interface Drawn {
  /** Format and words it was drawn from. */
  what: string
  file: File
  /** For the preview. */
  url: string
}

const canShareFile = (file: File) =>
  typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })

export interface PictureToDraw {
  format: PictureFormat
  text: AnyPictureText
  /** Part of the file name. Never says who the two are. */
  name: string
  /** Where it will stand, in the font of the text. */
  frame: RefObject<HTMLElement | null>
  /** Any element in the font of the headlines. */
  serif: RefObject<HTMLElement | null>
}

/** Draws a picture on this device when the visitor comes near its frame, then sends or saves it. */
export function usePicture({ format, text, name, frame, serif }: PictureToDraw) {
  /** Not before the visitor comes near it: most of the work is wasted otherwise. */
  const [near, setNear] = useState(false)
  const [drawn, setDrawn] = useState<Drawn | null>(null)
  const [failed, setFailed] = useState(false)
  const [sheet, setSheet] = useState(hasShareSheet)

  useEffect(() => {
    if (!frame.current || near) return
    const watch = new IntersectionObserver(
      ([{ isIntersecting }]) => isIntersecting && setNear(true),
      { rootMargin: '800px' }
    )
    watch.observe(frame.current)
    return () => watch.disconnect()
  }, [near, frame])

  const what = JSON.stringify([format, text])
  useEffect(() => {
    if (!near || !frame.current || !serif.current) return
    let current = true
    const [kind, words] = JSON.parse(what) as [PictureFormat, AnyPictureText]
    drawPicture(kind, words, { serif: serif.current, sans: frame.current }).then(
      (blob) => {
        if (!current) return
        const file = new File([blob], `destinypal-${name}-${kind}.png`, { type: 'image/png' })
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
  }, [near, what, name, frame, serif])

  // The last picture stays in the frame until the next one is ready.
  useEffect(() => () => URL.revokeObjectURL(drawn?.url ?? ''), [drawn])
  const ready = drawn?.what === what ? drawn : null

  return {
    failed,
    ready: ready !== null,
    /** Address of the picture for the frame: the last one that was drawn. */
    src: drawn?.url ?? null,
    /** The phone's own sheet takes pictures. */
    sheet,
    send: async () => {
      if (!ready) return
      const done = await share({ files: [ready.file] })
      if (done === 'shared') trackFunnel('compat_free.share_image')
      if (done === 'failed') setSheet(false)
    },
    save: () => {
      if (!ready) return
      const link = document.createElement('a')
      link.href = ready.url
      link.download = ready.file.name
      link.click()
      trackFunnel('compat_free.share_image')
    },
  }
}
