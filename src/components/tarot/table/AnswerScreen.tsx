'use client'

// 답 한 장. 위에서부터: 모아 보면 무슨 말인지 → 되묻는 질문 → 간직하기.
// 답을 첫 카드 앞에서 이미 했으면(opening) 되풀이하지 않는다. 그 화면을 건너뛰고 왔을 때만 여기서 한다.
// 카드 줄은 Stage 가 그리고, 여기서는 그 위에 투명한 단추를 얹어 카드마다 다시 들을 수 있게 한다.

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { Button } from '@/components/site/Button'
import { answerParts, offersPicture, shareCards } from '@/lib/tarot/table/answerPage'
import { piecesWithCardNames, type TextPiece } from '@/lib/tarot/table/looks'
import { isHeavy } from '@/lib/tarot/table/topic'
import { say, type DrawnCard, type Pair, type TableAnswer } from '@/lib/tarot/table/types'
import styles from './AnswerScreen.module.css'
import { AskBox } from './AskBox'
import { cardNameOf } from './InkFace'
import longPage from './longPage.module.css'
import { cardHeight, PHONE, placeOf, rowOrder, type TableSize } from './places'
import { Press, SealPress } from './Press'
import type { ScreenProps } from './props'
import { Pieces, ReaderWords } from './ReaderWords'
import { ReadingTrouble } from './ReadingTrouble'
import { SharePicture } from './SharePicture'
import { useArrival } from './useArrival'
import { Waiting } from './Waiting'

const TOGETHER: Pair = { en: 'Let me put them together.', ko: '카드들을 이어 볼게요.' }
const HEAR_AGAIN: Pair = { en: 'Hear it again.', ko: '다시 듣기.' }
const SEE_LATER: Pair = {
  en: 'Keep the page, and see how it turns out.',
  ko: '이 페이지를 간직하고, 어떻게 되는지 지켜봐요.',
}
/** 무거운 질문에는 말을 낮춘다. */
const IF_YOU_WANT_IT: Pair = {
  en: 'Keep this page, if you’d like it later.',
  ko: '나중에 다시 보고 싶으면 간직해 두세요.',
}
const KEEP: Pair = { en: 'Keep this page', ko: '이 페이지 간직하기' }
const SHARE: Pair = { en: 'Make a picture to share', ko: '공유할 그림 만들기' }
const ASK_ELSE: Pair = { en: 'Ask something else', ko: '다른 질문 하기' }

/** 이 탭에서 이미 다 들은 답. 카드를 되짚어 보고 돌아오면 기다리지 않고 바로 다 보인다. */
const heard = new Set<string>()

interface FrameProps extends Pick<ScreenProps, 'state' | 'size'> {
  /** 카드 줄 바로 밑. 넓은 화면에서는 왼쪽 칸이라 답을 읽는 동안 그대로 있다. */
  readonly left?: ReactNode
  readonly children: ReactNode
  readonly told?: boolean
  readonly onPointerDown?: () => void
}

function Frame(props: FrameProps) {
  const { state, size, left, children, told = true, onPointerDown } = props
  const table: TableSize = size ?? PHONE
  const under = Math.max(
    ...state.seats.map((_, i) => {
      const { y, w } = placeOf(i, 'row', state.seats, table)
      return y + cardHeight(w) / 2
    })
  )
  return (
    <section
      className={`${styles.answer} ${longPage.long}`}
      style={{ '--row': `${under}px` } as CSSProperties}
      data-told={told || undefined}
      onPointerDown={onPointerDown}
    >
      <div className={styles.left}>{left}</div>
      <div className={styles.right}>{children}</div>
    </section>
  )
}

interface AnswerProps extends ScreenProps {
  readonly answer: TableAnswer
  readonly drawn: readonly DrawnCard[]
}

const NOBODY: readonly number[] = []

function Answer(props: AnswerProps) {
  const { state, send, lang, size, calm, answer, drawn, showRow } = props
  const { readerLang, seats } = state
  const turnId = state.turnId ?? ''
  const root = useRef<HTMLDivElement>(null)
  const [sharing, setSharing] = useState(false)
  const heavy = isHeavy(state.question)
  const { thread, headline, body } = answerParts(answer, state.count, state.openingHeard)
  const names = drawn.map(({ card }) => card)

  const parts = useMemo(() => {
    const cards = drawn.map(({ card }) => card)
    return thread ? [{ pieces: piecesWithCardNames(thread, cards) }] : []
  }, [thread, drawn])
  /** 이름을 부른 카드가 줄에서 살짝 고개를 든다. */
  const nod = useCallback(
    (card: number) => {
      const el = root.current
        ?.closest('[data-step]')
        ?.querySelector<HTMLElement>(`[data-card="${card}"]`)
      if (calm || typeof el?.animate !== 'function') return
      const [flat, up] = ['0 0', '0 -10px']
      el.animate([{ translate: flat }, { translate: up }, { translate: flat }], {
        duration: 620,
        easing: 'ease-in-out',
      })
    },
    [calm]
  )
  const [named, setNamed] = useState(NOBODY)
  const onLook = useCallback(({ card }: TextPiece) => {
    if (card !== undefined) setNamed((before) => [...before, card])
  }, [])
  const [arrive] = useState(!calm && parts.length > 0 && !heard.has(turnId))
  const arrival = useArrival({ parts, arrive, onLook: arrive ? onLook : undefined })
  const told = arrival.said >= parts.length
  useEffect(() => {
    if (told) heard.add(turnId)
  }, [told, turnId])

  // 이름을 부르면 그 카드에서 아까 짚었던 곳에 다시 동그라미가 그려진다.
  const everyone = useMemo(() => {
    const cards = drawn.map(({ card }) => card)
    return piecesWithCardNames([thread, answer.overall].join('\n'), cards).flatMap(
      ({ card }) => card ?? []
    )
  }, [thread, answer.overall, drawn])
  const cards = state.reading.cards
  const circled = told ? everyone : named
  useLayoutEffect(() => {
    const spots = new Map<number, string>()
    for (const i of circled) {
      const spot = cards[i]?.looks[0]?.spot
      if (spot) spots.set(i, spot)
    }
    showRow({ spots })
    return () => showRow(null)
  }, [circled, cards, showRow])

  /** 글 속의 카드 이름을 누르면 카드 줄로 데려가 그 카드를 짚어 준다. */
  const showCard = (card: number) => {
    window.scrollTo?.({ top: 0, behavior: calm ? 'auto' : 'smooth' })
    root.current
      ?.querySelector<HTMLElement>(`[data-hear="${card}"]`)
      ?.focus({ preventScroll: true })
    window.setTimeout(() => nod(card), 380)
  }

  const table = size ?? PHONE
  const row = rowOrder(seats, table)
  return (
    <div ref={root}>
      <div className={styles.cards}>
        {row.map((i) => {
          const { x, y, w } = placeOf(i, 'row', seats, table)
          const name = cardNameOf(drawn[i].card, drawn[i].isReversed, lang)
          return (
            <Press
              key={seats[i].id}
              className={styles.hear}
              style={{
                left: x - w / 2,
                top: y - cardHeight(w) / 2,
                width: w,
                height: cardHeight(w),
              }}
              data-hear={i}
              disabled={!told}
              aria-label={`${say(seats[i].name, lang)}: ${name}. ${say(HEAR_AGAIN, lang)}`}
              onClick={() => send({ type: 'LOOK_AT', card: i })}
            />
          )
        })}
      </div>
      <Frame
        state={state}
        size={size}
        told={told}
        onPointerDown={told ? undefined : arrival.all}
        left={
          parts.length > 0 && (
            <div
              className={styles.thread}
              lang={readerLang}
              tabIndex={-1}
              data-focus=""
              aria-live="polite"
            >
              <ReaderWords parts={parts} {...arrival} onCard={showCard} />
            </div>
          )
        }
      >
        <div lang={readerLang}>
          {headline && (
            <h1
              className={styles.head}
              tabIndex={-1}
              data-focus={parts.length === 0 ? '' : undefined}
            >
              {headline}
            </h1>
          )}
          <div
            className={styles.body}
            tabIndex={-1}
            data-focus={parts.length === 0 && !headline ? '' : undefined}
          >
            {body.map((paragraph, i) => (
              <p key={i}>
                <Pieces pieces={piecesWithCardNames(paragraph, names)} onCard={showCard} />
              </p>
            ))}
          </div>
        </div>
        {/* 리더가 카드를 내려놓고 도움을 권한 리딩에는 되묻는 질문이 없다. 그때는 값도 묻지 않는다. */}
        {answer.ask && (
          <AskBox state={state} send={send} lang={lang} calm={calm} answer={answer} drawn={drawn} />
        )}
        <div className={styles.end}>
          <h2>{say(heavy ? IF_YOU_WANT_IT : SEE_LATER, lang)}</h2>
          <SealPress onClick={() => send({ type: 'KEEP' })}>{say(KEEP, lang)}</SealPress>
          {offersPicture(state) && (
            <Button kind="quiet" onClick={() => setSharing(true)}>
              {say(SHARE, lang)}
            </Button>
          )}
          <Button kind="quiet" onClick={() => send({ type: 'START_OVER' })}>
            {say(ASK_ELSE, lang)}
          </Button>
        </div>
      </Frame>
      {sharing && (
        <SharePicture
          {...shareCards(state, row)}
          question={state.question}
          lang={lang}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  )
}

export function AnswerScreen(props: ScreenProps) {
  const { state, lang, size, tryAgain } = props
  const { answer, status } = state.reading
  if (answer && state.drawn) return <Answer {...props} answer={answer} drawn={state.drawn} />
  return (
    <Frame state={state} size={size}>
      <div className={styles.wait} tabIndex={-1} data-focus="">
        {status === 'failed' ? (
          <ReadingTrouble state={state} lang={lang} tryAgain={tryAgain} />
        ) : (
          <Waiting lang={lang} title={TOGETHER} />
        )}
      </div>
    </Frame>
  )
}
