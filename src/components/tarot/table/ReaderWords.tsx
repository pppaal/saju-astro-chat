'use client'

// 리더의 말. 나오는 중인 문단만 낱말로 쪼개 하나씩 보이고, 다 나온 문단은 보통 글이다(복사하고 읽기 좋게).
// 그림의 한 곳을 가리키는 말과 다른 카드 이름은 누를 수 있다.

import type { KeyboardEvent, ReactNode } from 'react'
import type { TextPiece } from '@/lib/tarot/table/looks'
import styles from './ReaderWords.module.css'
import { WORD_MS, wordsIn, type Arrival, type Part } from './useArrival'

/** 낱말마다 조금씩 늦게 나타난다. first = 이 조각의 첫 낱말이 문단에서 몇 번째인지. */
function Arriving({ text, first }: { text: string; first: number }) {
  return wordsIn(text).map((word, i) => (
    <span
      key={i}
      className={styles.arriving}
      style={{ animationDelay: `${(first + i) * WORD_MS}ms` }}
    >
      {word}
    </span>
  ))
}

interface WordProps {
  readonly className: string
  readonly onPress: () => void
  readonly children: ReactNode
}

/** <button> 안의 글은 줄을 넘어가지 못해 문장이 어색하게 끊긴다. 그래서 글자 그대로 두고 단추 노릇만 시킨다. */
function Word({ className, onPress, children }: WordProps) {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    onPress()
  }
  return (
    <span role="button" tabIndex={0} className={className} onClick={onPress} onKeyDown={onKeyDown}>
      {children}
    </span>
  )
}

export interface PiecesProps {
  readonly pieces: readonly TextPiece[]
  readonly arriving?: boolean
  readonly onSpot?: (spot: string) => void
  readonly onCard?: (card: number) => void
}

/** 한 문단. 조각을 이으면 원래 글이다. */
export function Pieces({ pieces, arriving = false, onSpot, onCard }: PiecesProps) {
  let first = 0
  return pieces.map(({ text, spot, card }, i) => {
    const words = arriving ? <Arriving text={text} first={first} /> : text
    first += arriving ? wordsIn(text).length : 0
    if (spot === undefined && card === undefined) return <span key={i}>{words}</span>
    return (
      <Word
        key={i}
        className={spot ? styles.look : styles.card}
        onPress={() => (spot ? onSpot?.(spot) : onCard?.(card ?? 0))}
      >
        {words}
      </Word>
    )
  })
}

export interface ReaderWordsProps extends Pick<Arrival, 'said' | 'saying' | 'all'> {
  readonly parts: readonly Part[]
  readonly onSpot?: (spot: string) => void
  readonly onCard?: (card: number) => void
}

export function ReaderWords({ parts, said, saying, all, onSpot, onCard }: ReaderWordsProps) {
  return parts.map(({ pieces }, i) => {
    const waiting = i >= said && i !== saying
    return (
      <p
        key={i}
        data-part=""
        className={waiting ? styles.waiting : styles.part}
        // 아직 안 보이는 말에 글쇠로 먼저 닿았으면 기다리게 하지 않는다.
        onFocus={waiting ? all : undefined}
      >
        <Pieces pieces={pieces} arriving={i === saying} onSpot={onSpot} onCard={onCard} />
      </p>
    )
  })
}
