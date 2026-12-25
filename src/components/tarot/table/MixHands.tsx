'use client'

// 더미에 닿는 손. 손가락 · 마우스는 상 전체에서 받아 더미(pile)에게 그대로 전하고, 글쇠와 화면을 읽어 주는
// 기능에는 "몇 번째 카드" 슬라이더와 단추 하나를 준다. 무엇이 뽑혔는지만 화면에 알린다.

import { useRef, useState, type PointerEvent } from 'react'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import styles from './MixScreen.module.css'
import type { HandDone, Pile } from './pile'
import { Press } from './Press'

export interface MixHandsProps {
  readonly pile: Pile
  /** 손짓의 결과: 한 장을 뽑았거나, 덱을 뗐다. */
  readonly onDone: (done: NonNullable<HandDone>) => void
  /** 손이 닿았다 / 손으로 섞었다. */
  readonly onTouch: () => void
  readonly onStir: () => void
}

/** 손가락과 마우스. 화면 글보다 아래, 카드보다 위에 깔린다. */
export function MixHands({ pile, onDone, onTouch, onStir }: MixHandsProps) {
  const last = useRef(0)
  const at = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }
  const finish = (done: HandDone) => {
    if (done) onDone(done)
  }
  return (
    <div
      className={styles.hands}
      aria-hidden="true"
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button > 0) return
        // 손가락이 단추 위로 미끄러져도 손짓이 끊기지 않게.
        e.currentTarget.setPointerCapture?.(e.pointerId)
        last.current = e.timeStamp
        const { x, y } = at(e)
        pile.press(x, y)
        onTouch()
      }}
      onPointerMove={(e) => {
        if (!e.isPrimary) return
        const { x, y } = at(e)
        if (e.pointerType === 'mouse' && e.buttons === 0) return pile.look({ x, y })
        const done = pile.drag(x, y, (e.timeStamp - last.current) / 1000)
        last.current = e.timeStamp
        if (done) finish(done)
        else onStir()
      }}
      onPointerUp={(e) => {
        if (e.isPrimary) finish(pile.release())
      }}
      onPointerCancel={() => pile.cancel()}
      onPointerLeave={(e) => {
        if (e.buttons === 0) pile.look(null)
      }}
    />
  )
}

const PICK: Pair = { en: 'Face-down cards', ko: '뒤집어 놓은 카드' }
const TAKE: Pair = { en: 'Take this one', ko: '이 카드로' }
const CUT_HERE: Pair = { en: 'Cut it about here', ko: '이쯤에서 떼기' }
const cardAt = (at: number, of: number): Pair => ({
  en: `Card ${at} of ${of}`,
  ko: `${of}장 중 ${at}번째`,
})

/** 글쇠로 한 장을 고른다: 화살표로 옮겨 가면 그 카드가 들리고, Enter 나 단추로 뽑는다. */
export function KeyPicker(props: {
  readonly pile: Pile
  readonly lang: TableLang
  readonly cutting: boolean
  /** 더미에 남은 장수. */
  readonly left: number
  readonly onDone: MixHandsProps['onDone']
}) {
  const { pile, lang, cutting, left, onDone } = props
  const [value, setValue] = useState(0)
  const show = (to: number) => {
    const line = pile.line()
    const at = Math.max(0, Math.min(line.length - 1, to))
    setValue(at)
    pile.point(line[at] ?? null)
    return line[at]
  }
  const take = () => {
    if (cutting) {
      pile.cutAt(0.5)
      return onDone({ cut: true })
    }
    const id = pile.line()[value]
    if (id !== undefined) onDone({ take: id })
  }
  return (
    <>
      {!cutting && (
        <input
          type="range"
          className={styles.slider}
          aria-label={say(PICK, lang)}
          aria-valuetext={say(cardAt(Math.min(value + 1, left), left), lang)}
          min={0}
          max={left - 1}
          value={Math.min(value, left - 1)}
          onChange={(e) => show(Number(e.target.value))}
          onFocus={() => show(value)}
          onBlur={() => pile.point(null)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return
            e.preventDefault()
            take()
          }}
        />
      )}
      <Press
        className={styles.take}
        onFocus={() => !cutting && show(value)}
        onBlur={() => pile.point(null)}
        onClick={take}
      >
        {say(cutting ? CUT_HERE : TAKE, lang)}
      </Press>
    </>
  )
}
