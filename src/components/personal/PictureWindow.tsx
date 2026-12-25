'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { toBlob } from 'html-to-image'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import { logger } from '@/lib/logger'
import type { ShareKind } from '@/lib/share/shareUtm'
import { STORY_HEIGHT, STORY_WIDTH } from '@/lib/share/storyBrand'
import styles from './shareResult.module.css'

export type PictureForm = 'square' | 'tall'

const SIZE: Record<PictureForm, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  tall: { width: STORY_WIDTH, height: STORY_HEIGHT },
}

const WORDS = {
  en: {
    title: 'Your picture',
    square: 'Square',
    tall: 'Tall, for stories',
    note: {
      square: 'Post it or send it, wherever you like.',
      tall: 'This one leaves out your name and your birth date.',
    },
    making: 'Drawing your picture',
    failed: 'We couldn’t draw the picture. Please try again.',
    again: 'Try again',
    share: 'Share it',
    save: 'Save the picture',
    done: 'Close',
    alt: 'The picture you can share',
  },
  ko: {
    title: '공유할 이미지',
    square: '정사각형',
    tall: '스토리용 세로',
    note: {
      square: '저장해서 원하는 곳에 올려 보세요.',
      tall: '이 이미지에는 이름과 생년월일이 없어요.',
    },
    making: '이미지를 만드는 중이에요',
    failed: '이미지를 만들지 못했어요. 다시 시도해 주세요.',
    again: '다시 시도',
    share: '공유하기',
    save: '이미지 저장하기',
    done: '닫기',
    alt: '공유할 이미지',
  },
} as const

export interface PictureWindowProps {
  locale: SiteLocale
  kind: ShareKind
  file: string
  title: string
  text: string
  draw: (form: PictureForm) => ReactNode
  onClose: () => void
}

interface Picture {
  blob: Blob
  url: string
}

const pictures = (node: HTMLElement) =>
  Promise.all([...node.querySelectorAll('img')].map((img) => img.decode?.().catch(() => undefined)))

/** Draws the result as a picture file, shows it, and hands it over. */
export default function PictureWindow({
  locale,
  kind,
  file,
  title,
  text,
  draw,
  onClose,
}: PictureWindowProps) {
  const w = WORDS[locale]
  const studio = useRef<HTMLDivElement>(null)
  const [form, setForm] = useState<PictureForm>('square')
  const [done, setDone] = useState<Partial<Record<PictureForm, Picture>>>({})
  const [failed, setFailed] = useState(false)
  const picture = done[form]
  const drawing = !picture && !failed

  useEffect(() => {
    if (!drawing) return
    let left = false
    const make = async () => {
      const node = studio.current
      if (!node) return
      try {
        await Promise.all([pictures(node), document.fonts?.ready])
        const blob = await toBlob(node, { ...SIZE[form], pixelRatio: 1, cacheBust: true })
        if (left) return
        if (!blob) throw new Error('no picture')
        setDone((all) => ({ ...all, [form]: { blob, url: URL.createObjectURL(blob) } }))
      } catch (error) {
        if (left) return
        logger.error('[PictureWindow] not drawn', error instanceof Error ? error : undefined)
        setFailed(true)
      }
    }
    void make()
    return () => {
      left = true
    }
  }, [drawing, form])

  const urls = useRef<string[]>([])
  useEffect(() => {
    urls.current = Object.values(done).map(({ url }) => url)
  }, [done])
  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), [])

  const name = form === 'square' ? file : `destinypal-${kind}-story-${Date.now()}.png`

  const save = () => {
    if (!picture) return
    const link = document.createElement('a')
    link.href = picture.url
    link.download = name
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  const share = async () => {
    if (!picture) return
    const files = [new File([picture.blob], name, { type: 'image/png' })]
    try {
      if (navigator.canShare?.({ files })) {
        await navigator.share({ files, title, text: form === 'square' ? text : undefined })
        return
      }
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') return
      logger.error('[PictureWindow] not shared', error instanceof Error ? error : undefined)
    }
    save()
  }

  const choose = (next: PictureForm) => {
    setFailed(false)
    setForm(next)
  }

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  return (
    <Dialog
      title={w.title}
      cross={w.done}
      onClose={onClose}
      actions={
        failed ? (
          <Button onClick={() => setFailed(false)}>{w.again}</Button>
        ) : (
          <>
            {canShare && (
              <Button disabled={!picture} onClick={() => void share()}>
                {w.share}
              </Button>
            )}
            <Button kind={canShare ? 'second' : 'main'} disabled={!picture} onClick={save}>
              {w.save}
            </Button>
          </>
        )
      }
    >
      <div className={styles.forms}>
        {(['square', 'tall'] as const).map((each) => (
          <Button
            key={each}
            kind={each === form ? 'second' : 'quiet'}
            compact
            aria-pressed={each === form}
            onClick={() => choose(each)}
          >
            {w[each]}
          </Button>
        ))}
      </div>
      <div className={styles.preview} aria-busy={drawing || undefined}>
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- made here, never on a server
          <img src={picture.url} alt={w.alt} />
        ) : (
          <p role="status">{failed ? w.failed : w.making}</p>
        )}
      </div>
      <p>{w.note[form]}</p>
      {drawing && (
        <div className={styles.studio} aria-hidden="true">
          <div ref={studio}>{draw(form)}</div>
        </div>
      )}
    </Dialog>
  )
}
