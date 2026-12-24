'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import type { ArgumentPictureText } from '@/lib/compatibility/couplePicture/argument'
import type { PictureFormat } from '@/lib/compatibility/couplePicture/layout'
import css from './report.module.css'
import { usePicture } from './usePicture'
import { COUPLE_WORDS } from './words'

/** What one says and the other one hears, as a picture without names, right where people laugh. */
export function ArgumentPicture({
  text,
  locale,
  onOther,
}: {
  text: ArgumentPictureText
  locale: SiteLocale
  /** Whoever would rather post the headline. */
  onOther: () => void
}) {
  const w = COUPLE_WORDS[locale].argumentPicture
  const [format, setFormat] = useState<PictureFormat>('post')
  const frame = useRef<HTMLDivElement>(null)
  const serif = useRef<HTMLSpanElement>(null)
  const picture = usePicture({ format, text, name: 'argument', frame, serif })

  return (
    <div className={css.argumentPicture}>
      <span ref={serif} hidden className={css.sentence} />
      <div ref={frame} data-format={format}>
        {picture.src && (
          // eslint-disable-next-line @next/next/no-img-element -- drawn here, a blob
          <img src={picture.src} alt={w.alt(text.says, text.hears)} />
        )}
      </div>
      {picture.failed ? (
        <p role="status">{w.failed}</p>
      ) : (
        <div>
          <Button
            kind="second"
            wide
            disabled={!picture.ready}
            onClick={() => (picture.sheet ? void picture.send() : picture.save())}
          >
            {picture.sheet ? w.share : w.save}
          </Button>
          <p>{w.note}</p>
          <div className={css.others}>
            <Button
              kind="quiet"
              compact
              onClick={() => setFormat(format === 'post' ? 'story' : 'post')}
            >
              {format === 'post' ? w.toStory : w.toPost}
            </Button>
            <Button kind="quiet" compact onClick={onOther}>
              {w.toHeadline}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
