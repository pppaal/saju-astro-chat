'use client'

// 답 한 장. 위에서부터: 카드들을 잇는 말 → 어디로 기우는지 → 해 볼 일 하나 → 되묻는 질문 → 간직하기.
// 카드 줄은 Stage 가 그리고, 여기서는 그 위에 투명한 단추를 얹어 카드마다 다시 들을 수 있게 한다.

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import type { InkPrintId } from '@/lib/tarot/inkDeck/types'
import { answerParts, shareCards } from '@/lib/tarot/table/answerPage'
import { piecesWithCardNames, type TextPiece } from '@/lib/tarot/table/looks'
import { closingFor } from '@/lib/tarot/table/machine'
import { isHeavy, topicOf, type QuestionTopic } from '@/lib/tarot/table/topic'
import { say, type DrawnCard, type Pair, type TableAnswer } from '@/lib/tarot/table/types'
import styles from './AnswerScreen.module.css'
import { AskBox } from './AskBox'
import { cardNameOf } from './InkFace'
import longPage from './longPage.module.css'
import { cardHeight, PHONE, placeOf, rowOrder, type TableSize } from './places'
import { PlatePrint } from './PlatePrint'
import type { ScreenProps } from './props'
import { Pieces, ReaderWords } from './ReaderWords'
import { ReadingTrouble } from './ReadingTrouble'
import { SharePicture } from './SharePicture'
import { useArrival } from './useArrival'
import { Waiting } from './Waiting'

const TOGETHER: Pair = { en: 'Let me put them together.', ko: '카드들을 이어 볼게요.' }
const HEAR_AGAIN: Pair = { en: 'Hear it again.', ko: '다시 듣기.' }
const ONE_THING: Pair = { en: 'One thing to do', ko: '해 볼 일 하나' }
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

const PRINT: Record<QuestionTopic, InkPrintId> = {
  work: 'lamp',
  love: 'phone',
  money: 'page',
  choice: 'ships',
  general: 'cup',
}

/** 이 탭에서 이미 다 들은 답. 카드를 되짚어 보고 돌아오면 기다리지 않고 바로 다 보인다. */
const heard = new Set<string>()

interface FrameProps extends Pick<ScreenProps, 'state' | 'size'> {
  /** 카드 줄 바로 밑. 넓은 화면에서는 왼쪽 칸이라 답을 읽는 동안 그대로 있다. */
  readonly left?: ReactNode
  readonly children: ReactNode
  readonly told?: boolean
  readonly onPointerDown?: () => void
}

function Frame({ state, size, left, children, told = true, onPointerDown }: FrameProps) {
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

/** 큰 글씨가 두세 줄을 넘지 않게, 긴 문장은 작게. */
const sizeOf = (text: string): 'short' | 'middle' | 'long' =>
  text.length <= 24 ? 'short' : text.length <= 48 ? 'middle' : 'long'

interface AnswerProps extends ScreenProps {
  readonly answer: TableAnswer
  readonly drawn: readonly DrawnCard[]
}

function Answer(props: AnswerProps) {
  const { state, send, lang, size, calm, answer, drawn } = props
  const { readerLang, seats } = state
  const turnId = state.turnId ?? ''
  const root = useRef<HTMLDivElement>(null)
  const [sharing, setSharing] = useState(false)
  const heavy = isHeavy(state.question)
  const { thread, headline, body, act } = answerParts(answer, state.count)
  const names = drawn.map(({ card }) => card)

  const threadText = thread.join('\n')
  const parts = useMemo(
    () =>
      threadText
        ? threadText.split('\n').map((line) => ({
            pieces: piecesWithCardNames(
              line,
              drawn.map(({ card }) => card)
            ),
          }))
        : [],
    [threadText, drawn]
  )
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
  const onLook = useCallback(
    ({ card }: TextPiece) => {
      if (card !== undefined) nod(card)
    },
    [nod]
  )
  const [arrive] = useState(!calm && parts.length > 0 && !heard.has(turnId))
  const arrival = useArrival({ parts, arrive, onLook: arrive ? onLook : undefined })
  const told = arrival.said >= parts.length
  useEffect(() => {
    if (told) heard.add(turnId)
  }, [told, turnId])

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
  const closing = closingFor(state)
  return (
    <div ref={root}>
      <div className={styles.cards}>
        {row.map((i) => {
          const { x, y, w } = placeOf(i, 'row', seats, table)
          const name = cardNameOf(drawn[i].card, drawn[i].isReversed, lang)
          return (
            <button
              key={seats[i].id}
              type="button"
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
          <div className={styles.body}>
            {body.map((paragraph, i) => (
              <p key={i}>
                <Pieces pieces={piecesWithCardNames(paragraph, names)} onCard={showCard} />
              </p>
            ))}
            {closing && <p className={styles.told}>{closing}</p>}
          </div>
        </div>
        {act.first && (
          <div className={styles.plate}>
            <PlatePrint id={heavy ? 'cup' : PRINT[topicOf(state.question)]} />
            <p className={styles.label}>{say(ONE_THING, lang)}</p>
            <h2 lang={readerLang} data-size={sizeOf(act.first)}>
              {act.first}
            </h2>
            {act.rest && <p lang={readerLang}>{act.rest}</p>}
          </div>
        )}
        {/* 리더가 카드를 내려놓고 도움을 권한 리딩에는 되묻는 질문이 없다. 그때는 값도 묻지 않는다. */}
        {answer.ask && (
          <AskBox state={state} send={send} lang={lang} calm={calm} answer={answer} drawn={drawn} />
        )}
        <div className={styles.end}>
          <h2>{say(heavy ? IF_YOU_WANT_IT : SEE_LATER, lang)}</h2>
          <button type="button" className={styles.keep} onClick={() => send({ type: 'KEEP' })}>
            {say(KEEP, lang)}
          </button>
          {!heavy && answer.ask && (
            <button type="button" className={styles.link} onClick={() => setSharing(true)}>
              {say(SHARE, lang)}
            </button>
          )}
          <button
            type="button"
            className={styles.link}
            onClick={() => send({ type: 'START_OVER' })}
          >
            {say(ASK_ELSE, lang)}
          </button>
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
