// src/components/tarot/table/useTableSize.ts
//
// 상의 크기를 잰다. 글자를 키운 전화에서는 글이 얼마나 커졌는지도 함께 — 자리 계산(places.ts)이 그만큼
// 카드를 줄이고, 카드 밑의 글은 이름표가 끝난 데서 시작한다.

import { useEffect, useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react'
import type { Seat } from '@/lib/tarot/table/types'
import { LYING, underSeats, type TableSize } from './places'

/** room 의 첫 자식은 100px 짜리 글자 한 줄이다(TarotTable.module.css 의 .room > i). */
export function useTableSize(room: RefObject<HTMLElement | null>): TableSize | null {
  const [size, setSize] = useState<TableSize | null>(null)
  useEffect(() => {
    const el = room.current
    if (!el) return
    const letter = el.firstElementChild as HTMLElement | null
    const read = () => {
      const lying = window.matchMedia?.(LYING).matches ?? false
      const letters = Math.min(2, Math.max(1, (letter?.offsetHeight ?? 0) / 100))
      setSize({ width: el.clientWidth, height: el.clientHeight, lying, letters })
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(read)
    watch.observe(el)
    if (letter) watch.observe(letter)
    return () => watch.disconnect()
  }, [room])
  return size
}

/** 놓은 카드와 이름표 밑에서 글이 시작되게 하는 style. 키운 글자로는 이름표가 세 줄도 된다. */
export function useUnderSeats(
  here: RefObject<HTMLElement | null>,
  seats: readonly Seat[],
  size: TableSize | null
): CSSProperties {
  const [low, setLow] = useState(0)
  useLayoutEffect(() => {
    const table = here.current?.closest('[data-step]')
    if (!table) return
    const top = table.getBoundingClientRect().top
    const names = [...table.querySelectorAll('[data-seat] > span')]
    setLow(Math.max(0, ...names.map((name) => name.getBoundingClientRect().bottom - top)))
  }, [here, seats, size])
  if (!size) return {}
  const usual = underSeats(seats, size)
  return { '--under-seats': `${low > usual ? Math.ceil(low) + 8 : usual}px` } as CSSProperties
}
