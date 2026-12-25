'use client'

import { useState, type ReactNode } from 'react'
import { Button } from '@/components/site/Button'
import { lazyWindow, LoadPageAgain } from '@/components/site/lazyWindow'
import type { SiteLocale } from '@/components/site/links'
import { trackFunnel, type FunnelEvent } from '@/lib/metrics/trackFunnel'
import type { ShareKind } from '@/lib/share/shareUtm'
import styles from './shareResult.module.css'
import { useSendLink, type LinkOrder } from './useSendLink'

// The picture is drawn by a large package. It loads when somebody asks for a picture, not before.
const PictureWindow = lazyWindow(() => import('./PictureWindow'), LoadPageAgain)

const WORDS = {
  en: {
    link: 'Share a link',
    linking: 'Making the link',
    picture: 'Get a picture',
    copied: 'Link copied',
    failed: 'We couldn’t make the link. Please try again.',
  },
  ko: {
    link: '링크로 공유하기',
    linking: '링크를 만드는 중이에요',
    picture: '이미지로 저장하기',
    copied: '링크를 복사했어요',
    failed: '링크를 만들지 못했어요. 다시 시도해 주세요.',
  },
} as const

export interface ShareResultProps {
  locale: SiteLocale
  kind: ShareKind
  /** One line on what a friend gets. */
  text: string
  link: Omit<LinkOrder, 'field' | 'copied' | 'failed'> & { event?: FunnelEvent }
  picture: {
    file: string
    title: string
    text: string
    /** 'tall' goes to everybody who follows somebody, so it must hold no name and no birthday. */
    draw: (form: 'square' | 'tall') => ReactNode
    event?: FunnelEvent
  }
}

/** Two ways to show a result to a friend: a link to a page of its own, or a picture. */
export function ShareResult({ locale, kind, text, link, picture }: ShareResultProps) {
  const w = WORDS[locale]
  const { busy, send, dialog } = useSendLink(locale)
  const [open, setOpen] = useState(false)

  const shareLink = () => {
    if (link.event) trackFunnel(link.event)
    void send({ ...link, field: 'url', copied: w.copied, failed: w.failed })
  }

  const askPicture = () => {
    if (picture.event) trackFunnel(picture.event)
    setOpen(true)
  }

  return (
    <div className={styles.share}>
      <p>{text}</p>
      <div>
        <Button kind="second" compact busy={busy} busyLabel={w.linking} onClick={shareLink}>
          {w.link}
        </Button>
        <Button kind="second" compact onClick={askPicture}>
          {w.picture}
        </Button>
      </div>
      {open && (
        <PictureWindow
          locale={locale}
          kind={kind}
          file={picture.file}
          title={picture.title}
          text={picture.text}
          draw={picture.draw}
          onClose={() => setOpen(false)}
        />
      )}
      {dialog}
    </div>
  )
}
