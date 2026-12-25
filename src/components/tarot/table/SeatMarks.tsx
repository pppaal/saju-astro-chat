'use client'

// 자리 위에 얹는 것: 다음 카드가 놓일 자리의 붉은 테두리와, 놓은 카드를 바꾸는 단추.
// 카드와 점선 자리 자체는 Stage 가 그린다.

import type { CSSProperties } from 'react'
import { nextSeat, type TableState } from '@/lib/tarot/table/machine'
import { say, type Pair, type Seat, type TableLang } from '@/lib/tarot/table/types'
import { cardOutline } from './outline'
import { cardHeight, placeOf, type Place, type TableSize } from './places'
import { Press } from './Press'
import styles from './MixScreen.module.css'

const over = ({ x, y, w, r }: Place, least = 0): CSSProperties => {
  const width = Math.max(w, least)
  const height = Math.max(cardHeight(w), least)
  return {
    width,
    height,
    transform: `translate(${x - width / 2}px, ${y - height / 2}px) rotate(${r}deg)`,
  }
}

const placedLabel = ({ name }: Seat): Pair => ({
  en: `${name.en}: a card, face down. Swap it.`,
  ko: `${name.ko}: 엎어 둔 카드. 다른 카드로 바꾸기.`,
})

export interface SeatMarksProps {
  readonly state: TableState
  readonly size: TableSize
  readonly lang: TableLang
  readonly onSwap: (index: number | null) => void
}

export function SeatMarks({ state, size, lang, onSwap }: SeatMarksProps) {
  const { seats, picks, swap } = state
  const next = nextSeat(state)
  const at = next === null ? null : placeOf(next, 'seats', seats, size)
  return (
    <>
      {at && (
        <svg
          className={styles.mark}
          style={over({ ...at, r: 0 })}
          data-swap={swap !== null}
          aria-hidden="true"
        >
          <path d={cardOutline(next ?? 0, at.w)} />
        </svg>
      )}
      {picks.map((pick, i) => (
        <Press
          key={seats[i].id}
          className={styles.placed}
          style={over(placeOf(i, 'seats', seats, size), 44)}
          aria-label={say(placedLabel(seats[i]), lang)}
          aria-pressed={swap === i}
          data-pick={pick}
          onClick={() => onSwap(swap === i ? null : i)}
        />
      ))}
    </>
  )
}
