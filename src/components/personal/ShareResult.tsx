'use client'

import { useState, type ReactNode } from 'react'
import { Button } from '@/components/site/Button'
import { useDialog } from '@/components/site/Dialog'
import { lazyWindow, LoadPageAgain } from '@/components/site/lazyWindow'
import type { SiteLocale } from '@/components/site/links'
import { useToast } from '@/components/site/Toast'
import { apiFetch } from '@/lib/api'
import { logger } from '@/lib/logger'
import { trackFunnel, type FunnelEvent } from '@/lib/metrics/trackFunnel'
import type { ShareKind } from '@/lib/share/shareUtm'
import { copyToClipboard } from '@/lib/utils/clipboard'
import styles from './shareResult.module.css'

// The picture is drawn by a large package. It loads when somebody asks for a picture, not before.
const PictureWindow = lazyWindow(() => import('./PictureWindow'), LoadPageAgain)

const WORDS = {
  en: {
    link: 'Share a link',
    linking: 'Making the link',
    picture: 'Get a picture',
    copied: 'Link copied',
    copyYourself: 'Copy the link',
    failed: 'We couldn’t make the link. Please try again.',
    network: 'We couldn’t reach our server. Check your connection and try again.',
  },
  ko: {
    link: '링크로 공유하기',
    linking: '링크를 만드는 중이에요',
    picture: '이미지로 저장하기',
    copied: '링크를 복사했어요',
    copyYourself: '링크를 직접 복사해 주세요',
    failed: '링크를 만들지 못했어요. 다시 시도해 주세요.',
    network: '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
  },
} as const

export interface ShareResultProps {
  locale: SiteLocale
  kind: ShareKind
  /** One line on what a friend gets. */
  text: string
  link: {
    /** The server keeps what stands in the body and answers with the address of a page that shows it. */
    path: string
    body: object
    title: string
    text: string
    /** Copies the sentence together with the address. */
    withText?: boolean
    event?: FunnelEvent
  }
  picture: {
    file: string
    title: string
    text: string
    /** 'tall' goes to everybody who follows somebody, so it must hold no name and no birthday. */
    draw: (form: 'square' | 'tall') => ReactNode
    event?: FunnelEvent
  }
}

const cancelled = (error: unknown) => (error as { name?: string } | null)?.name === 'AbortError'

/** Two ways to show a result to a friend: a link to a page of its own, or a picture. */
export function ShareResult({ locale, kind, text, link, picture }: ShareResultProps) {
  const w = WORDS[locale]
  const toast = useToast()
  const { tell, dialog } = useDialog(locale)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)

  const shareLink = async () => {
    if (link.event) trackFunnel(link.event)
    setBusy(true)
    try {
      const response = await apiFetch(link.path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(link.body),
      })
      const answer = (await response.json().catch(() => null)) as { data?: { url?: string } } | null
      const url = answer?.data?.url
      if (!response.ok || !url) {
        toast.error(w.failed)
        return
      }
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: link.title, text: link.text, url })
          return
        } catch (error) {
          if (cancelled(error)) return
        }
      }
      if (await copyToClipboard(link.withText ? `${link.text}\n${url}` : url)) {
        toast.success(w.copied)
      } else {
        void tell({ title: w.copyYourself, text: url })
      }
    } catch (error) {
      logger.error('[ShareResult] no link', error instanceof Error ? error : undefined)
      toast.error(w.network)
    } finally {
      setBusy(false)
    }
  }

  const askPicture = () => {
    if (picture.event) trackFunnel(picture.event)
    setOpen(true)
  }

  return (
    <div className={styles.share}>
      <p>{text}</p>
      <div>
        <Button
          kind="second"
          compact
          busy={busy}
          busyLabel={w.linking}
          onClick={() => void shareLink()}
        >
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
