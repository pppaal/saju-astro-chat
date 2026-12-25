'use client'

// 한 장씩 뒤집고 읽는다. 카드는 Stage 가 그리고, 여기에는 자리 이름과 말과 단추만 있다.
//   뒤집기 전   모서리를 들거나, "대신 뒤집어 주세요"를 누른다. 첫 카드만 크레딧이 쓰인다.
//   넘어가는 중  그림이 다 나올 때까지 말을 아낀다.
//   읽는 중     카드는 위(옆)에 그대로 있고 말이 한 문단씩 나온다. 답을 먼저 하는 리딩이면 첫 카드의
//               말 앞에 여는 말이 선다.

import { useCallback, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Button } from '@/components/site/Button'
import { inkIdOf } from '@/lib/tarot/inkDeck/ids'
import { spotFor } from '@/lib/tarot/inkDeck/spots'
import { paragraphsOf, piecesWithLooks, type TextPiece } from '@/lib/tarot/table/looks'
import { cardReady, costOf, isWaiting } from '@/lib/tarot/table/machine'
import { say, type CardReading, type Pair } from '@/lib/tarot/table/types'
import { useInkCard } from './InkFace'
import { nextWords } from './nextWords'
import { aroundCard, isBeside, isDesk, PHONE, placeOf } from './places'
import type { ScreenProps } from './props'
import { ReadingTrouble } from './ReadingTrouble'
import styles from './ReadScreen.module.css'
import type { Part } from './useArrival'
import { Waiting } from './Waiting'
import { creditsWord } from './words'
import { useKeepFocus, WordsBox } from './WordsBox'

const LIFT_FINGER: Pair = {
  en: 'Lift a corner with your finger.',
  ko: '손가락으로 모서리를 들어 보세요.',
}
const LIFT_MOUSE: Pair = { en: 'Drag a corner to lift it.', ko: '모서리를 끌어 들어 보세요.' }
const LIFT_NEXT: Pair = {
  en: 'Now this one. Lift the corner.',
  ko: '이번엔 이 카드예요. 모서리를 들어 보세요.',
}
const LIFT_LAST: Pair = {
  en: 'Last one. Lift the corner.',
  ko: '마지막이에요. 모서리를 들어 보세요.',
}
const WHEN_READY: Pair = { en: 'Ready when you are.', ko: '준비되면 말해 주세요.' }
const HERE_NEXT: Pair = { en: 'Here’s the next one.', ko: '다음 카드예요.' }
const TURN_FOR_ME: Pair = { en: 'Turn it for me', ko: '대신 뒤집어 주세요' }
const usesCredits = (n: number): Pair => ({
  en: `uses ${creditsWord(n).en}`,
  ko: `${creditsWord(n).ko} 사용`,
})
/** 손으로 뒤집는 사람도 값을 먼저 읽을 수 있게 카드 밑에 적어 둔다. */
const priceLine = (n: number, only: boolean): Pair => ({
  en: `Turning this card uses ${creditsWord(n).en}.${only ? '' : ' The others are free to turn.'}`,
  ko: `이 카드를 뒤집을 때 ${creditsWord(n).ko}이 쓰여요.${only ? '' : ' 나머지는 그냥 뒤집으면 돼요.'}`,
})
/** 되찾지 못해 카드를 도로 덮었을 때. 값을 이미 냈으면 서버가 다시 받지 않는다. */
const coveredLine = (n: number): Pair => ({
  en: `I lost my place, so your cards are face down again. Turning this one uses ${creditsWord(n).en}, unless you’ve already paid for this reading.`,
  ko: `읽다가 끊겨서 카드를 다시 덮어 두었어요. 이 카드를 뒤집으면 ${creditsWord(n).ko}이 쓰여요. 이미 낸 리딩이라면 또 쓰이지 않아요.`,
})
const JUST_LOOK: Pair = { en: 'Look at it for a second.', ko: '잠깐 그림만 보세요.' }
const UPSIDE_DOWN: Pair = {
  en: 'It came up upside down. Look at it first.',
  ko: '거꾸로 나왔네요. 먼저 그림부터 보세요.',
}

const TO_ANSWER: Pair = { en: 'Back to the answer', ko: '답으로 돌아가기' }

function TurnPanel({ state, lang, size, calm, opening, turnNext }: ScreenProps) {
  const first = state.turned === 0
  const last = state.at === state.count - 1
  const cost = costOf(state.count)
  let line: Pair | null = null
  if (opening === 'look') line = state.drawn?.[state.at]?.isReversed ? UPSIDE_DOWN : JUST_LOOK
  else if (opening) line = null
  else if (calm) line = first ? WHEN_READY : HERE_NEXT
  else if (first) line = size && isDesk(size) ? LIFT_MOUSE : LIFT_FINGER
  else line = last ? LIFT_LAST : LIFT_NEXT
  return (
    <div className={styles.turn}>
      <p className={styles.line} role="status">
        {line && say(line, lang)}
      </p>
      {!opening && (
        <>
          <Button wide onClick={turnNext}>
            <span>
              {say(TURN_FOR_ME, lang)} {first && <small>{say(usesCredits(cost), lang)}</small>}
            </span>
          </Button>
          {first && (
            <p className={styles.price}>
              {say(state.covered ? coveredLine(cost) : priceLine(cost, state.count === 1), lang)}
            </p>
          )}
        </>
      )}
    </div>
  )
}

interface CardWordsProps extends ScreenProps {
  /** 아직 쓰고 있으면 null. 첫 카드면 그동안 여는 말이 서 있다. */
  readonly card: CardReading | null
  /** 처음 듣는 카드면 말이 하나씩 나온다. */
  readonly fresh: boolean
  /** 답을 보고 되짚어 온 것이면 단추는 하나, 답으로. */
  readonly cameBack: boolean
  readonly onHeard: (card: number) => void
}

function CardWords(props: CardWordsProps) {
  const { state, send, lang, calm, card, fresh, cameBack, onHeard, pointAt } = props
  const { at } = state
  const drawn = state.drawn?.[at]
  const drawing = useInkCard(drawn ? inkIdOf(drawn.card.id) : null)
  const before = (at === 0 && state.reading.opening) || undefined
  const parts = useMemo<Part[]>(() => {
    if (!card) return []
    // 이 그림에 없는 자리를 가리킨 말은 누를 수 없는 보통 글이다. 눌러도 동그라미가 없을 테니까.
    const looks =
      drawing === undefined
        ? card.looks
        : card.looks.flatMap(({ spot, words }) => {
            const there = drawing && spotFor(drawing, { spot, words })
            return there ? [{ spot: there, words }] : []
          })
    return paragraphsOf(card.interpretation).map((text) => ({
      pieces: piecesWithLooks(text, looks),
    }))
  }, [card, drawing])
  const onLook = useCallback(({ spot }: TextPiece) => pointAt(spot ?? null), [pointAt])
  const onTold = useCallback(() => onHeard(at), [onHeard, at])
  /** 같은 곳을 다시 누르면 동그라미를 처음부터 다시 그린다. */
  const onSpot = (spot: string) => {
    pointAt(null)
    window.requestAnimationFrame(() => pointAt(spot))
  }
  const toAnswer = () => {
    for (let i = at; i < state.count; i++) send({ type: 'NEXT' })
  }
  return (
    <WordsBox
      before={before}
      parts={parts}
      waiting={
        !card && <Waiting key={before ? 'small' : 'big'} lang={lang} small={Boolean(before)} />
      }
      fresh={fresh}
      lang={lang}
      readerLang={state.readerLang}
      calm={calm}
      onLook={onLook}
      onSpot={onSpot}
      onTold={onTold}
    >
      <Button wide onClick={cameBack ? toAnswer : () => send({ type: 'NEXT' })}>
        {say(cameBack ? TO_ANSWER : nextWords(state.seats, at, state.reading.opening !== ''), lang)}
      </Button>
    </WordsBox>
  )
}

export function ReadScreen(props: ScreenProps) {
  const { state, lang, tryAgain, opening } = props
  const { step, at, turnId, reading } = state
  const size = props.size ?? PHONE
  const reads = step === 'read' && !opening
  const place = placeOf(at, 'open', state.seats, size, { at, reading: reads })
  const title = useRef<HTMLHeadingElement>(null)
  const card = reading.cards[at]

  // 답을 이미 보고 온 사람인가 — 그러면 모든 카드의 말이 바로 보이고, 단추는 답으로 돌아간다.
  const [cameBack] = useState(step === 'read' && state.turned === state.count && !isWaiting(state))
  const [heard, setHeard] = useState<ReadonlySet<number>>(
    () => new Set(cameBack ? state.seats.keys() : [])
  )
  const onHeard = useCallback(
    (i: number) => setHeard((before) => (before.has(i) ? before : new Set(before).add(i))),
    []
  )
  useKeepFocus(title, `${step} ${at} ${reading.status}`)

  let inside: ReactNode
  if (!reads) inside = <TurnPanel {...props} />
  else if (reading.status === 'failed') {
    inside = (
      <div className={styles.lower}>
        <div className={styles.words}>
          <ReadingTrouble state={state} lang={lang} tryAgain={tryAgain} />
        </div>
      </div>
    )
  } else {
    inside = (
      <CardWords
        key={`${turnId}:${at}`}
        {...props}
        card={card && cardReady(state, at) ? card : null}
        fresh={!heard.has(at)}
        cameBack={cameBack}
        onHeard={onHeard}
      />
    )
  }

  const around = aroundCard(place, size, reads)
  return (
    <section
      className={styles.read}
      data-beside={isBeside(size) || undefined}
      style={{ '--under': `${around.words}px` } as CSSProperties}
    >
      <h1
        ref={title}
        data-focus=""
        tabIndex={-1}
        className={styles.seat}
        style={{ top: around.title, left: place.x }}
      >
        {say(state.seats[at].name, lang)}
      </h1>
      {inside}
    </section>
  )
}
