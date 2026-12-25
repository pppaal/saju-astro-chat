'use client'

import { useSession } from 'next-auth/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { SelectField, TickField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { useToast } from '@/components/site/Toast'
import { useCardLook } from '@/components/tarot/cards/CardLook'
import { apiFetch } from '@/lib/api'
import { tarotLogger } from '@/lib/logger'
import { shareBrandDomain } from '@/lib/share/storyBrand'
import { findCardImageBySavedName } from '@/lib/tarot/cardNameIndex'
import {
  drawReading,
  PICTURE_SHAPES,
  readLook,
  type PictureContent,
  type PictureShape,
} from '@/lib/tarot/readingPicture'
import { sentenceToShare } from '@/lib/tarot/shareSentence'
import type { SavedTarotReading } from './historyClientUtils'
import styles from './history.module.css'
import { cardIdOf, cardName, readingTitle, spreadName } from './readingWords'
import { HISTORY_WORDS } from './words'

const FILE = 'tarot-reading.png'

interface Drawn {
  blob: Blob
  url: string
}

function canShareFiles(): boolean {
  try {
    const file = new File([''], FILE, { type: 'image/png' })
    return navigator.canShare?.({ files: [file] }) ?? false
  } catch {
    return false
  }
}

/** Draws again whenever something changes. The last picture stays until the new one is ready. */
function usePicture(content: PictureContent) {
  const deck = useCardLook()
  const place = useRef<HTMLDivElement>(null)
  const [picture, setPicture] = useState<Drawn | 'none' | null>(null)
  useEffect(() => {
    let live = true
    const element = place.current
    if (!element) return
    void drawReading(content, readLook(element), deck)
      .catch((error: unknown) => {
        tarotLogger.error('[history] picture failed', error instanceof Error ? error : undefined)
        return null
      })
      .then((blob) => {
        if (live) setPicture(blob ? { blob, url: URL.createObjectURL(blob) } : 'none')
      })
    return () => {
      live = false
    }
  }, [content, deck])
  useEffect(() => {
    if (!picture || picture === 'none') return
    return () => URL.revokeObjectURL(picture.url)
  }, [picture])
  return { place, picture }
}

/** Closing the phone's own share sheet is not a mistake. */
const wasClosed = (error: unknown) => error instanceof Error && error.name === 'AbortError'

export interface ShareReadingProps {
  reading: SavedTarotReading
  locale: SiteLocale
  onClose: () => void
}

/** A picture to post or a link to send. The question stays off both until the visitor ticks it. */
export default function ShareReading({ reading, locale, onClose }: ShareReadingProps) {
  const words = HISTORY_WORDS[locale].share
  const toast = useToast()
  const { data: session } = useSession()
  const [shape, setShape] = useState<PictureShape>('post')
  const [withQuestion, setWithQuestion] = useState(false)
  const [linkBusy, setLinkBusy] = useState(false)
  const [linkText, setLinkText] = useState('')
  const [canShare] = useState(canShareFiles)

  const spread = spreadName(reading, locale)
  const title = readingTitle(reading, locale)
  const asked = title !== spread
  const sentence = sentenceToShare(reading.interpretation.overallMessage, session?.user?.name)

  const content = useMemo<PictureContent>(() => {
    const names = reading.cards.map((card) => cardName(card, locale)).join(', ')
    return {
      cards: reading.cards.map((card) => ({ id: cardIdOf(card), reversed: card.isReversed })),
      spread,
      names: sentence ? names : '',
      line: sentence || names,
      question: withQuestion ? title : undefined,
      site: shareBrandDomain(),
      shape,
    }
  }, [reading, locale, spread, sentence, withQuestion, title, shape])
  const { place, picture } = usePicture(content)
  const ready = picture && picture !== 'none' ? picture : null

  const save = () => {
    if (!ready) return
    const link = document.createElement('a')
    link.href = ready.url
    link.download = FILE
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  const sharePicture = async () => {
    if (!ready) return
    try {
      await navigator.share({ files: [new File([ready.blob], FILE, { type: 'image/png' })] })
    } catch (error) {
      if (!wasClosed(error)) save()
    }
  }

  const makeLink = async (): Promise<string | null> => {
    const response = await apiFetch('/api/tarot/share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        isKo: locale === 'ko',
        question: withQuestion ? title.slice(0, 200) : spread,
        spreadTitle: spread,
        cards: reading.cards.slice(0, 10).map((card) => {
          const { image, name } = findCardImageBySavedName(card, 0)
          const shown = locale === 'ko' ? card.nameKo || name : name
          return { name: shown, image, isReversed: card.isReversed }
        }),
        keyMessage: sentence,
      }),
    })
    if (!response.ok) return null
    const answer = (await response.json()) as { data?: { url?: string } }
    return answer.data?.url ?? null
  }

  const shareLink = async () => {
    setLinkBusy(true)
    setLinkText('')
    const url = await makeLink().catch(() => null)
    setLinkBusy(false)
    if (!url) return setLinkText(words.linkFailed)
    if (typeof navigator.share === 'function') {
      try {
        return await navigator.share({ title: spread, text: sentence || spread, url })
      } catch (error) {
        if (wasClosed(error)) return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.success(words.linkCopied)
    } catch {
      setLinkText(`${words.linkHere} ${url}`)
    }
  }

  return (
    <Dialog
      title={words.title}
      text={words.text}
      onClose={onClose}
      cross={words.close}
      actions={
        <>
          <Button onClick={canShare ? sharePicture : save} disabled={!ready}>
            {canShare ? words.picture : words.save}
          </Button>
          <Button kind="second" onClick={shareLink} busy={linkBusy} busyLabel={words.linkBusy}>
            {words.link}
          </Button>
          {canShare && (
            <Button kind="quiet" onClick={save} disabled={!ready}>
              {words.save}
            </Button>
          )}
        </>
      }
    >
      <div ref={place} className={styles.preview}>
        {ready ? (
          // eslint-disable-next-line @next/next/no-img-element -- made on this device a moment ago
          <img
            src={ready.url}
            width={1080}
            height={PICTURE_SHAPES[shape].height}
            alt={`${words.preview}. ${content.names} ${content.line}`}
          />
        ) : (
          <p role="status">{picture === 'none' ? words.noPicture : words.drawing}</p>
        )}
      </div>
      {asked && (
        <TickField
          checked={withQuestion}
          onChange={(event) => setWithQuestion(event.target.checked)}
        >
          {words.question}
        </TickField>
      )}
      <SelectField
        label={words.size}
        value={shape}
        onChange={(event) => setShape(event.target.value as PictureShape)}
      >
        {(Object.keys(PICTURE_SHAPES) as PictureShape[]).map((name) => (
          <option key={name} value={name}>
            {words.sizes[name]}
          </option>
        ))}
      </SelectField>
      {linkText && <p role="alert">{linkText}</p>}
    </Dialog>
  )
}
