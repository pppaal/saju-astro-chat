'use client'

import { Curve } from '@/components/personal/Curve'
import { SharePicture } from '@/components/personal/SharePicture'
import { ShareResult } from '@/components/personal/ShareResult'
import type { SiteLocale } from '@/components/site/links'
import type { SharedLife } from '@/lib/report/facts/lifeFacts'
import styles from './life.module.css'
import { LIFE_WORDS } from './words'

interface ShareLifeProps {
  locale: SiteLocale
  life: SharedLife
  tagline: string
}

/** Shares the curve and the name of the pattern. The page behind the link is /r/<token>. */
export function ShareLife({ locale, life, tagline }: ShareLifeProps) {
  const { share: w, curve } = LIFE_WORDS[locale]
  const { typeName = '', headline, curve: values, markerIndex } = life
  const last = values.length - 1
  return (
    <ShareResult
      locale={locale}
      kind="life"
      text={w.text}
      link={{
        path: '/api/life/share',
        body: life,
        title: w.linkTitle,
        text: w.linkText(typeName),
        withText: true,
        event: 'destiny.share_link',
      }}
      picture={{
        file: 'destinypal-life-type.png',
        title: w.pictureTitle,
        text: headline,
        event: 'destiny.share_image',
        draw: (form) => (
          <SharePicture tall={form === 'tall'} label={w.label} title={typeName} invite={w.invite}>
            {tagline && <p>{tagline}</p>}
            <div className={styles.picture}>
              <Curve
                values={values}
                alt={w.curve}
                now={
                  markerIndex === undefined
                    ? undefined
                    : { at: markerIndex / last, label: curve.now }
                }
              />
            </div>
          </SharePicture>
        ),
      }}
    />
  )
}
