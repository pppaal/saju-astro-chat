'use client'

// 공유할 그림 만들기. 그림은 이 기기에서 그려지고(drawSharePicture.ts) 어디에도 올라가지 않는다.
// 질문은 처음에는 빠져 있다 — 켜야만 들어간다.

import { useCallback, useEffect, useState } from 'react'
import { Button, IconButton } from '@/components/site/Button'
import { BackMark } from '@/components/site/icons'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { useModalDismiss } from '@/hooks/useModalA11y'
import type { ShareCard } from '@/lib/tarot/table/answerPage'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import { lineWithoutName, useCallerNames } from './callerNames'
import { dayWords } from './days'
import { cardNameOf, InkFace } from './InkFace'
import { Press } from './Press'
import {
  makeSharePicture,
  SHARE_SHAPES,
  SHARE_TONES,
  type ShareShape,
  type ShareTone,
} from './drawSharePicture'
import styles from './SharePicture.module.css'
import { Switch } from './Switch'
import { useBackCloses } from './useBackButton'

const BACK: Pair = { en: 'Back', ko: '뒤로' }
const TITLE: Pair = { en: 'A picture to share', ko: '공유할 그림' }
const FROM_READING: Pair = { en: 'One card from my reading', ko: '내 리딩에서 나온 한 장' }
const FOR_TODAY: Pair = { en: 'My card for today', ko: '오늘 내 카드' }
const WHICH: Pair = { en: 'Which card?', ko: '어느 카드로 할까요?' }
const COLOR: Pair = { en: 'Paper color', ko: '종이 색' }
const TONE_NAMES: Record<ShareTone, Pair> = {
  paper: { en: 'Paper', ko: '종이색' },
  red: { en: 'Red', ko: '붉은색' },
  night: { en: 'Night', ko: '남색' },
}
const SHAPE: Pair = { en: 'Shape', ko: '모양' }
const SHAPE_NAMES: Record<ShareShape, Pair> = {
  post: { en: 'Post', ko: '게시물' },
  story: { en: 'Story', ko: '스토리' },
}
const SHOW_QUESTION: Pair = { en: 'Show my question', ko: '내 질문도 보이기' }
const STAYS_OFF: Pair = {
  en: 'Your question stays off the picture unless you turn it on.',
  ko: '켜지 않으면 질문은 그림에 들어가지 않아요.',
}
const SHARE: Pair = { en: 'Share', ko: '공유하기' }
const SAVE: Pair = { en: 'Save picture', ko: '그림 저장' }
const SAVED: Pair = {
  en: 'Saved. If you can’t find it, press and hold the picture instead.',
  ko: '저장했어요. 안 보이면 그림을 길게 눌러 저장해 보세요.',
}
const DRAWING: Pair = { en: 'Drawing it now.', ko: '그리고 있어요.' }
const CANT: Pair = {
  en: 'I couldn’t make it here. Take a screenshot instead.',
  ko: '여기서는 그림을 만들지 못했어요. 화면을 캡처해 주세요.',
}

export interface SharePictureProps {
  readonly cards: readonly ShareCard[]
  /** 처음에 고를 카드. */
  readonly first?: number
  /** 없으면 질문 스위치도 없다(오늘의 카드). */
  readonly question?: string
  readonly lang: TableLang
  readonly onClose: () => void
}

interface Made {
  readonly blob: Blob
  readonly url: string
  /** 어떤 선택으로 그린 그림인지. 지금의 선택과 다르면 아직 내보내지 않는다. */
  readonly of: string
}

type Picture = Parameters<typeof makeSharePicture>[0]
/** line 이 null 이면 넣을 말이 아직 정해지지 않은 것이다. */
type PictureToBe = Omit<Picture, 'line'> & { readonly line: Picture['line'] | null }

/**
 * 고른 것이 바뀔 때마다 새 그림. 만드는 동안에는 앞의 그림이 보이지만(`made`), 저장하고 보낼 수
 * 있는 것은 지금 고른 대로 그려진 그림뿐이다(`ready`).
 */
function usePicture(content: PictureToBe): {
  readonly made: Made | null | 'failed'
  readonly ready: Made | null
} {
  const [made, setMade] = useState<Made | null | 'failed'>(null)
  const { card, isReversed, cardName, label, date, line, question, tone, shape } = content
  const choice = JSON.stringify({ ...content, card: card.id })
  useEffect(() => {
    if (line === null) return
    let live = true
    void makeSharePicture({
      card,
      isReversed,
      cardName,
      label,
      date,
      line,
      question,
      tone,
      shape,
    })
      .catch(() => null)
      .then((blob) => {
        if (!live) return
        setMade(blob ? { blob, url: URL.createObjectURL(blob), of: choice } : 'failed')
      })
    return () => {
      live = false
    }
  }, [card, isReversed, cardName, label, date, line, question, tone, shape, choice])
  useEffect(() => {
    if (!made || made === 'failed') return
    return () => URL.revokeObjectURL(made.url)
  }, [made])
  return { made, ready: made && made !== 'failed' && made.of === choice ? made : null }
}

function save(url: string): void {
  const link = document.createElement('a')
  link.href = url
  link.download = 'my-card.png'
  document.body.appendChild(link)
  link.click()
  link.remove()
}

function canShareFiles(): boolean {
  try {
    const file = new File([''], 'my-card.png', { type: 'image/png' })
    return navigator.canShare?.({ files: [file] }) ?? false
  } catch {
    return false
  }
}

export function SharePicture(props: SharePictureProps) {
  const { cards, first = 0, question, lang, onClose } = props
  const inside = useFocusTrap(true, { autoFocus: false })
  const close = useCallback(() => onClose(), [onClose])
  useModalDismiss(true, close)
  useBackCloses(close)

  const [which, setWhich] = useState(first)
  const [tone, setTone] = useState<ShareTone>('paper')
  const [shape, setShape] = useState<ShareShape>('post')
  const [withQuestion, setWithQuestion] = useState(false)
  const [note, setNote] = useState<Pair | null>(null)
  const [today] = useState(() => new Date())
  // 이 창은 누른 다음에야 그려진다(서버에서 그려지지 않는다) — 바로 물어봐도 된다.
  const [shares] = useState(canShareFiles)

  const { card, isReversed, lines } = cards[which]
  const cardName = cardNameOf(card, isReversed, lang)
  const names = useCallerNames()
  const line =
    names === 'asking'
      ? null
      : names === 'unknown'
        ? cardName
        : lineWithoutName(lines, names, cardName)
  const { made, ready } = usePicture({
    card,
    isReversed,
    cardName: line === cardName ? '' : cardName,
    label: say(question === undefined ? FOR_TODAY : FROM_READING, lang),
    date: dayWords(today, lang, { month: 'short', day: 'numeric' }),
    line,
    question: withQuestion && question ? question : null,
    tone,
    shape,
  })

  const share = async () => {
    if (!ready) return
    const file = new File([ready.blob], 'my-card.png', { type: 'image/png' })
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      // 닫은 것은 실패가 아니다.
      if (error instanceof DOMException && error.name === 'AbortError') return
      save(ready.url)
      setNote(SAVED)
    }
  }
  const shapeOf = SHARE_SHAPES[shape]
  return (
    <div
      ref={inside}
      className={styles.page}
      role="dialog"
      aria-modal="true"
      aria-label={say(TITLE, lang)}
      tabIndex={-1}
      lang={lang}
    >
      <div className={styles.bar}>
        <IconButton label={say(BACK, lang)} onClick={close}>
          <BackMark />
        </IconButton>
        <h2>{say(TITLE, lang)}</h2>
      </div>
      <div className={styles.inside}>
        <div
          className={styles.picture}
          data-shape={shape}
          style={{ background: SHARE_TONES[tone].paper, aspectRatio: `1080 / ${shapeOf.height}` }}
        >
          {made && made !== 'failed' && (
            // eslint-disable-next-line @next/next/no-img-element -- 방금 이 기기에서 만든 그림
            <img
              src={made.url}
              data-old={ready ? undefined : ''}
              alt={[cardName, line, withQuestion ? question : null].filter(Boolean).join('. ')}
            />
          )}
          {made === null && <p style={{ color: SHARE_TONES[tone].ink }}>{say(DRAWING, lang)}</p>}
        </div>
        <div className={styles.side}>
          {cards.length > 1 && (
            <>
              <p className={styles.which}>{say(WHICH, lang)}</p>
              <div className={styles.row} role="group" aria-label={say(WHICH, lang)}>
                {cards.map((drawn, i) => (
                  <Press
                    key={drawn.card.id}
                    className={styles.pick}
                    aria-pressed={i === which}
                    aria-label={cardNameOf(drawn.card, drawn.isReversed, lang)}
                    onClick={() => setWhich(i)}
                  >
                    <InkFace
                      card={drawn.card}
                      isReversed={drawn.isReversed}
                      width={46}
                      lang={lang}
                    />
                  </Press>
                ))}
              </div>
            </>
          )}
          <div className={styles.row}>
            <div className={styles.group} role="group" aria-label={say(COLOR, lang)}>
              {(Object.keys(SHARE_TONES) as ShareTone[]).map((name) => (
                <Press
                  key={name}
                  className={styles.swatch}
                  style={{ background: SHARE_TONES[name].paper }}
                  aria-pressed={name === tone}
                  aria-label={say(TONE_NAMES[name], lang)}
                  onClick={() => setTone(name)}
                />
              ))}
            </div>
            <div className={styles.group} role="group" aria-label={say(SHAPE, lang)}>
              {(Object.keys(SHARE_SHAPES) as ShareShape[]).map((name) => (
                <Press
                  key={name}
                  className={styles.shape}
                  aria-pressed={name === shape}
                  onClick={() => setShape(name)}
                >
                  {say(SHAPE_NAMES[name], lang)}
                </Press>
              ))}
            </div>
          </div>
          {question && (
            <Switch
              className={styles.switch}
              label={say(SHOW_QUESTION, lang)}
              on={withQuestion}
              onChange={setWithQuestion}
            />
          )}
          {made !== 'failed' && (
            <div className={styles.two}>
              {/* 그리는 동안에는 누를 수 없지만(busy) 글쇠로 지나갈 수는 있다. */}
              {shares && (
                <Button wide busy={!ready} onClick={() => void share()}>
                  {say(SHARE, lang)}
                </Button>
              )}
              <Button
                kind={shares ? 'second' : 'main'}
                wide
                busy={!ready}
                onClick={() => {
                  if (!ready) return
                  save(ready.url)
                  setNote(SAVED)
                }}
              >
                {say(SAVE, lang)}
              </Button>
            </div>
          )}
          <p className={styles.note} role="status">
            {made === 'failed'
              ? say(CANT, lang)
              : note
                ? say(note, lang)
                : question
                  ? say(STAYS_OFF, lang)
                  : ''}
          </p>
        </div>
      </div>
    </div>
  )
}
