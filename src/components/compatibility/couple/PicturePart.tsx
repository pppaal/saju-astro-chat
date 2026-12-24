'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import type { PictureFormat } from '@/lib/compatibility/couplePicture/layout'
import { pictureText } from '@/lib/compatibility/couplePicture/text'
import type { CoupleReport } from '@/lib/compatibility/coupleReport/types'
import { shareBrandDomain } from '@/lib/share/storyBrand'
import { Choices, Tick } from './Choices'
import css from './report.module.css'
import { usePicture } from './usePicture'
import { COUPLE_WORDS } from './words'

/** The headline as a picture for a story or a post. Names only when the visitor says so. */
export function PicturePart({
  report,
  locale,
  onOther,
}: {
  report: CoupleReport
  locale: SiteLocale
  /** Back to the picture of the argument, where there is one. */
  onOther?: () => void
}) {
  const w = COUPLE_WORDS[locale].picture
  const [format, setFormat] = useState<PictureFormat>('story')
  const [named, setNamed] = useState(false)
  const text = pictureText(report, {
    locale,
    named,
    kicker: w.kicker,
    site: w.site(shareBrandDomain()),
  })
  const frame = useRef<HTMLDivElement>(null)
  const serif = useRef<HTMLSpanElement>(null)
  const picture = usePicture({ format, text, name: text.pictures.join('-'), frame, serif })
  const askNames = report.form !== 'crush' && report.people.some(({ name }) => name)

  return (
    <>
      <span ref={serif} hidden className={css.sentence} />
      <div ref={frame} className={css.picture} data-format={format}>
        {picture.failed ? (
          <p role="status">{w.failed}</p>
        ) : (
          <>
            <div>
              {picture.src ? (
                // eslint-disable-next-line @next/next/no-img-element -- drawn here, a blob
                <img src={picture.src} alt={w.alt(text.line)} />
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
              {picture.sheet && (
                <Button
                  kind="second"
                  wide
                  disabled={!picture.ready}
                  onClick={() => void picture.send()}
                >
                  {w.share}
                </Button>
              )}
              <Button
                kind={picture.sheet ? 'quiet' : 'second'}
                wide={!picture.sheet}
                disabled={!picture.ready}
                onClick={picture.save}
              >
                {w.save}
              </Button>
              {onOther && (
                <Button kind="quiet" compact onClick={onOther}>
                  {w.toArgument}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </>
  )
}
