'use client'

// 자리 위에 얹는 것: 다음 카드가 놓일 자리의 붉은 테두리와, 놓은 카드를 바꾸는 단추.
// 카드와 점선 자리 자체는 Stage 가 그린다.

import { useMemo, type CSSProperties } from 'react'
import { flattenPath, tremorField } from '@/lib/tarot/inkDeck/path'
import { nextSeat, type TableState } from '@/lib/tarot/table/machine'
import { say, type Pair, type Seat, type TableLang } from '@/lib/tarot/table/types'
import { cardHeight, placeOf, type Place, type TableSize } from './places'
import styles from './MixScreen.module.css'

/** 손으로 그은 카드 모양 테두리. */
function handDrawn(seed: number, w: number): string {
  const h = cardHeight(w)
  const card =
    `M4 0 L${w - 4} 0 Q${w} 0 ${w} 4 L${w} ${h - 4} Q${w} ${h} ${w - 4} ${h} ` +
    `L4 ${h} Q0 ${h} 0 ${h - 4} L0 4 Q0 0 4 0 Z`
  const shake = tremorField(seed + 5, 60, 1.1)
  const points = flattenPath(card, 6)[0].pts.map((p) =>
    shake(p)
      .map((v) => v.toFixed(1))
      .join(' ')
  )
  return `M${points.join('L')}Z`
}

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
  const width = at?.w ?? 0
  const line = useMemo(() => (width ? handDrawn(next ?? 0, width) : ''), [next, width])
  return (
    <>
      {at && (
        <svg className={styles.mark} style={over(at)} data-swap={swap !== null} aria-hidden="true">
          <path d={line} />
        </svg>
      )}
      {picks.map((pick, i) => (
        <button
          key={seats[i].id}
          type="button"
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
