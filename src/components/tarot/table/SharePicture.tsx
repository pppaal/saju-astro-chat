'use client'

// 공유할 그림 만들기. 그림은 이 기기에서 그려지고(sharePicture.ts) 어디에도 올라가지 않는다.
// 질문은 처음에는 빠져 있다 — 켜야만 들어간다.

import { useSession } from 'next-auth/react'
import { useCallback, useEffect, useState } from 'react'
import { cleanShareHook } from '@/components/tarot/shareCardData'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { useModalDismiss } from '@/hooks/useModalA11y'
import type { ShareCard } from '@/lib/tarot/table/answerPage'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import { dayWords } from './days'
import { inkSans, inkSerif } from './fonts'
import { cardNameOf, InkFace } from './InkFace'
import {
  makeSharePicture,
  SHARE_SHAPES,
  SHARE_TONES,
  type ShareShape,
  type ShareTone,
} from './sharePicture'
import styles from './SharePicture.module.css'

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

/** 글이 그 사람을 이름으로 부르는가. 소문자로 쓰인 것은 이름이 아니라 보통 낱말이다(will · hope). */
function callsByName(line: string, userName: string): boolean {
  const words = line.match(/\p{L}[\p{L}\p{M}-]*/gu) ?? []
  return userName.split(/\s+/).some((name) => {
    // 한글 이름은 성을 떼고 부르고, 뒤에 조사가 붙는다.
    if (/^[가-힣]{2,}$/.test(name)) return line.includes(name.length > 2 ? name.slice(1) : name)
    const same = (word: string) => word.toLowerCase() === name.toLowerCase()
    return name.length > 1 && words.some((word) => /^\p{Lu}/u.test(word) && same(word))
  })
}

/** 그림에 넣을 한 줄. 로그인한 이름이 섞여 있는 줄은 쓰지 않는다. */
export function lineWithoutName(
  lines: readonly string[],
  userName: string | null | undefined,
  otherwise: string
): string {
  const clean = lines.map((line) => cleanShareHook(line, 60)).filter(Boolean)
  return clean.find((line) => !callsByName(line, userName ?? '')) ?? otherwise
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
}

/** 고른 것이 바뀔 때마다 새 그림. 만드는 동안에는 앞의 그림이 남아 있다. */
function usePicture(content: Parameters<typeof makeSharePicture>[0]): Made | null | 'failed' {
  const [made, setMade] = useState<Made | null | 'failed'>(null)
  const { card, isReversed, cardName, label, date, line, question, tone, shape } = content
  useEffect(() => {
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
        if (live) setMade(blob ? { blob, url: URL.createObjectURL(blob) } : 'failed')
      })
    return () => {
      live = false
    }
  }, [card, isReversed, cardName, label, date, line, question, tone, shape])
  useEffect(() => {
    if (!made || made === 'failed') return
    return () => URL.revokeObjectURL(made.url)
  }, [made])
  return made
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
  const { data: session } = useSession()
  const inside = useFocusTrap(true, { autoFocus: false })
  const close = useCallback(() => onClose(), [onClose])
  useModalDismiss(true, close)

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
  const line = lineWithoutName(lines, session?.user?.name, cardName)
  const made = usePicture({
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
  const ready = made && made !== 'failed' ? made : null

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
      className={`${styles.page} ${inkSerif.variable} ${inkSans.variable}`}
      role="dialog"
      aria-modal="true"
      aria-label={say(TITLE, lang)}
      tabIndex={-1}
      lang={lang}
    >
      <header className={styles.bar}>
        <button type="button" className={styles.back} aria-label={say(BACK, lang)} onClick={close}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M14.8 4.6c-3 2.3-5.3 4.6-7 7.2 1.9 2.8 4.3 5.2 7.2 7.4" />
          </svg>
        </button>
        <h2>{say(TITLE, lang)}</h2>
      </header>
      <div className={styles.inside}>
        <div
          className={styles.picture}
          data-shape={shape}
          style={{ background: SHARE_TONES[tone].paper, aspectRatio: `1080 / ${shapeOf.height}` }}
        >
          {ready && (
            // eslint-disable-next-line @next/next/no-img-element -- 방금 이 기기에서 만든 그림
            <img
              src={ready.url}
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
                  <button
                    key={drawn.card.id}
                    type="button"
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
                  </button>
                ))}
              </div>
            </>
          )}
          <div className={styles.row}>
            <div className={styles.group} role="group" aria-label={say(COLOR, lang)}>
              {(Object.keys(SHARE_TONES) as ShareTone[]).map((name) => (
                <button
                  key={name}
                  type="button"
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
                <button
                  key={name}
                  type="button"
                  className={styles.shape}
                  aria-pressed={name === shape}
                  onClick={() => setShape(name)}
                >
                  {say(SHAPE_NAMES[name], lang)}
                </button>
              ))}
            </div>
          </div>
          {question && (
            <label className={styles.switch}>
              <input
                type="checkbox"
                role="switch"
                checked={withQuestion}
                onChange={(e) => setWithQuestion(e.target.checked)}
              />
              <span>{say(SHOW_QUESTION, lang)}</span>
            </label>
          )}
          <div className={styles.two}>
            {/* 그리는 동안에도 글쇠로 지나갈 수 있어야 하므로 disabled 가 아니다. */}
            {shares && (
              <button
                type="button"
                className={styles.share}
                aria-disabled={!ready}
                onClick={() => void share()}
              >
                {say(SHARE, lang)}
              </button>
            )}
            <button
              type="button"
              className={shares ? styles.save : styles.share}
              aria-disabled={!ready}
              onClick={() => {
                if (!ready) return
                save(ready.url)
                setNote(SAVED)
              }}
            >
              {say(SAVE, lang)}
            </button>
          </div>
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
