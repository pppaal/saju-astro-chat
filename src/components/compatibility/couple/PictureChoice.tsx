'use client'

import { useState } from 'react'
import type { SiteLocale } from '@/components/site/links'
import type { ArgumentPictureText } from '@/lib/compatibility/couplePicture/argument'
import type { CoupleReport } from '@/lib/compatibility/coupleReport/types'
import { ArgumentPicture } from './ArgumentPicture'
import { PicturePart } from './PicturePart'
import css from './report.module.css'

/** One picture to post, right under the argument: what was said there, or the headline. */
export function PictureChoice({
  report,
  argued,
  locale,
}: {
  report: CoupleReport
  argued: ArgumentPictureText
  locale: SiteLocale
}) {
  const [headline, setHeadline] = useState(false)
  if (headline) {
    return (
      <div className={css.headlinePicture}>
        <PicturePart report={report} locale={locale} onOther={() => setHeadline(false)} />
      </div>
    )
  }
  return <ArgumentPicture text={argued} locale={locale} onOther={() => setHeadline(true)} />
}
