import type { ReactNode } from 'react'
import { siteFonts } from '@/components/site/fonts'
import { InkArt, type InkArtName } from '@/components/site/InkArt'
import { shareBrandDomain, storyBrandHandle } from '@/lib/share/storyBrand'
import styles from './sharePicture.module.css'

export interface SharePictureProps {
  tall: boolean
  /** Above the headline: what this is. */
  label: string
  title: string
  art?: InkArtName
  /** Name and birthday, only on the square one. */
  who?: string
  /** At the foot, before the address: why a friend should go there. */
  invite: string
  children: ReactNode
}

/** A sheet of paper that becomes a picture file: 1080 by 1080, or 1080 by 1920 for a story. */
export function SharePicture({
  tall,
  label,
  title,
  art,
  who,
  invite,
  children,
}: SharePictureProps) {
  const handle = tall ? storyBrandHandle() : null
  return (
    <div className={`${siteFonts} ${styles.sheet}`} data-tall={tall || undefined}>
      <div className={styles.head}>
        <span>DestinyPal</span>
        {who && <span>{who}</span>}
      </div>
      <div className={styles.middle}>
        {art && <InkArt name={art} height={tall ? 340 : 230} first />}
        <p className={styles.label}>{label}</p>
        <p className={styles.title}>{title}</p>
        {children}
      </div>
      <div className={styles.foot}>
        <span>{invite}</span>
        <b>
          {shareBrandDomain()}
          {handle && ` · @${handle}`}
        </b>
      </div>
    </div>
  )
}
