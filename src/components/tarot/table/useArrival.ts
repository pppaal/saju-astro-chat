// src/components/tarot/table/useArrival.ts
//
// 리더의 말이 한 문단씩 나온다. 다음 문단이 화면 밖이면 거기서 멈추고 읽는 사람을 기다린다 —
// 카드에서 눈을 떼고 글을 쫓아가지 않게.
//
// 글 자체는 처음부터 전부 화면에 있고(안 보이게) 여기서는 어디까지 보일지만 정한다. 그래서 화면을 읽어
// 주는 기능은 기다리지 않고 다 읽고, 문단이 나올 때 줄이 밀리지도 않는다.

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { TextPiece } from '@/lib/tarot/table/looks'

/** 낱말 하나가 나오는 간격. */
export const WORD_MS = 34
/** 마지막 낱말이 다 나타날 때까지. */
const SETTLE_MS = 300
/** 문단과 문단 사이의 숨. */
const BREATH_MS = 480
/** 제목을 읽을 시간. */
const FIRST_MS = 420
/** 연필은 그 말을 하는 순간보다 조금 늦게 움직인다. */
const PENCIL_MS = 120
/** 상자 아래쪽에서 글이 옅어지는 높이(ReadScreen.module.css 의 .words). */
const EDGE = 20

export interface Part {
  readonly pieces: readonly TextPiece[]
  /** 화면 밖이어도 멈추지 않고 거기로 데려간다(방금 누른 단추에 대한 말). */
  readonly jump?: boolean
}

export interface Arrival {
  /** 다 나온 문단 수. 문단 수와 같으면 다 말한 것이다. */
  readonly said: number
  /** 지금 나오고 있는 문단. */
  readonly saying: number | null
  /** 다음 문단이 화면 밖이라 기다리는 중. */
  readonly paused: boolean
  readonly goOn: () => void
  /** 기다리지 않고 전부. */
  readonly all: () => void
}

/** 낱말마다 자른 글. 공백은 앞 낱말에 붙는다 — 이으면 원래 글이다. */
export const wordsIn = (text: string): string[] => text.match(/\s*\S+\s*/g) ?? [text]

/** 문단 안에서 무언가를 가리키는 말(그림의 한 곳 · 다른 카드)이 몇 번째 낱말에서 시작하는지. */
function looksIn(part: Part): Array<{ look: TextPiece; after: number }> {
  let after = 0
  const found: Array<{ look: TextPiece; after: number }> = []
  for (const piece of part.pieces) {
    if (piece.spot !== undefined || piece.card !== undefined) found.push({ look: piece, after })
    after += wordsIn(piece.text).length
  }
  return found
}

const lengthOf = (part: Part) =>
  part.pieces.reduce((n, { text }) => n + wordsIn(text).length, 0) * WORD_MS + SETTLE_MS

export interface ArrivalInput {
  /** 글이 스크롤되는 상자. 문단에는 data-part 가 붙어 있다. 없으면(문서와 함께 흐르면) 기다리지 않는다. */
  readonly box?: RefObject<HTMLElement | null>
  readonly parts: readonly Part[]
  /** false 면 처음부터 다 보인다. */
  readonly arrive: boolean
  /** 그 말이 나오는 순간. */
  readonly onLook?: (look: TextPiece) => void
}

export function useArrival({ box, parts, arrive, onLook }: ArrivalInput): Arrival {
  const [said, setSaid] = useState(arrive ? 0 : parts.length)
  const [saying, setSaying] = useState<number | null>(null)
  const [paused, setPaused] = useState(false)
  const shown = arrive ? Math.min(said, parts.length) : parts.length
  const hasNext = shown < parts.length
  const jumps = parts[shown]?.jump ?? false
  const latest = useRef({ parts, onLook })
  useEffect(() => {
    latest.current = { parts, onLook }
  })

  const partAt = useCallback(
    (i: number) => box?.current?.querySelectorAll<HTMLElement>('[data-part]')[i] ?? null,
    [box]
  )
  /** 다음 문단의 첫 줄들이 지금 보이는 곳 안에 있는가. 크기를 모르면(시험 환경) 있다고 본다. */
  const fits = useCallback(() => {
    const el = box?.current
    const part = partAt(shown)
    if (!el || !part || el.clientHeight === 0) return true
    const top = part.offsetTop - el.scrollTop
    return top + Math.min(part.offsetHeight, 60) <= el.clientHeight - EDGE
  }, [box, partAt, shown])
  const bring = useCallback(
    (i: number, behavior: ScrollBehavior = 'smooth') => {
      box?.current?.scrollTo?.({ top: (partAt(i)?.offsetTop ?? 0) - 12, behavior })
    },
    [box, partAt]
  )

  // 다음 문단을 시작할 때
  useEffect(() => {
    if (!hasNext || saying !== null || paused) return
    const timer = window.setTimeout(
      () => {
        if (!fits()) {
          if (!jumps) return setPaused(true)
          bring(shown)
        }
        setSaying(shown)
      },
      shown === 0 ? FIRST_MS : BREATH_MS
    )
    return () => window.clearTimeout(timer)
  }, [hasNext, jumps, shown, saying, paused, fits, bring])

  // 말하는 동안: 가리키는 말이 나올 때 동그라미를 치고, 다 말하면 다음으로
  useEffect(() => {
    if (saying === null) return
    const part = latest.current.parts[saying]
    if (!part) return
    const timers = looksIn(part).map(({ look, after }) =>
      window.setTimeout(() => latest.current.onLook?.(look), PENCIL_MS + after * WORD_MS)
    )
    timers.push(
      window.setTimeout(() => {
        setSaid(saying + 1)
        setSaying(null)
      }, lengthOf(part))
    )
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [saying])

  // 멈춰 있을 때 손으로 내려도 이어서 나온다
  useEffect(() => {
    const el = box?.current
    if (!paused || !el) return
    const onScroll = () => {
      if (!fits()) return
      setPaused(false)
      setSaying(shown)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [box, paused, fits, shown])

  // 처음부터 다 보일 때는 첫 번째로 가리키는 곳만 짚어 준다
  useEffect(() => {
    if (arrive) return
    const first = latest.current.parts.flatMap(looksIn)[0]
    if (first) latest.current.onLook?.(first.look)
  }, [arrive])

  // 움직임 없이 보는 사람도 방금 누른 단추에 대한 말로 데려간다
  const length = useRef(parts.length)
  useEffect(() => {
    const before = length.current
    length.current = parts.length
    if (!arrive && parts.length > before) bring(before, 'auto')
  }, [arrive, parts.length, bring])

  const goOn = useCallback(() => {
    bring(shown)
    setPaused(false)
    setSaying(shown)
  }, [bring, shown])
  const all = useCallback(() => {
    const { parts: every, onLook: point } = latest.current
    const left = every.slice(shown).flatMap(looksIn)[0]
    if (left) point?.(left.look)
    setSaying(null)
    setPaused(false)
    setSaid(every.length)
  }, [shown])
  return { said: shown, saying: arrive ? saying : null, paused, goOn, all }
}
