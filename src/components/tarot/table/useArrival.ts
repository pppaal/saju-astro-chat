// src/components/tarot/table/useArrival.ts
//
// 리더의 말이 한 문단씩 나온다. 다음 문단이 화면 밖이면 거기서 멈추고 읽는 사람을 기다린다 —
// 카드에서 눈을 떼고 글을 쫓아가지 않게.
//
// 글 자체는 처음부터 전부 화면에 있고(안 보이게) 여기서는 어디까지 보일지만 정한다. 그래서 화면을 읽어
// 주는 기능은 기다리지 않고 다 읽고, 문단이 나올 때 줄이 밀리지도 않는다.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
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
/** 한 화면 내려갈 때 앞 화면의 마지막 줄을 남긴다. 어디까지 읽었는지 찾지 않게. */
const OVERLAP = 40

export interface Part {
  readonly pieces: readonly TextPiece[]
}

export interface Arrival {
  /** 다 나온 문단 수. 문단 수와 같으면 다 말한 것이다. */
  readonly said: number
  /** 지금 나오고 있는 문단. */
  readonly saying: number | null
  /** 다음 문단이 화면 밖이라 기다리는 중. */
  readonly paused: boolean
  /** 첫 문단이 아직 한 번도 화면에 나온 적이 없다 — 그 위의 여는 말이 상자보다 길다. */
  readonly ahead: boolean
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
  const [met, setMet] = useState(false)
  const shown = arrive ? Math.min(said, parts.length) : parts.length
  const hasNext = shown < parts.length
  const here = parts.length > 0
  const latest = useRef({ parts, onLook })
  useEffect(() => {
    latest.current = { parts, onLook }
  })

  const partAt = useCallback(
    (i: number) => box?.current?.querySelectorAll<HTMLElement>('[data-part]')[i] ?? null,
    [box]
  )
  /** 그 문단의 첫 줄들이 지금 보이는 곳 안에 있는가. 크기를 모르면(시험 환경) 있다고 본다. */
  const fits = useCallback(
    (i: number) => {
      const el = box?.current
      const part = partAt(i)
      if (!el || !part || el.clientHeight === 0) return true
      const top = part.offsetTop - el.scrollTop
      return top + Math.min(part.offsetHeight, 60) <= el.clientHeight - EDGE
    },
    [box, partAt]
  )

  // 첫 문단이 화면에 처음 들어오는 때. 그려지기 전에 본다 — 단추가 바뀌는 것이 비치지 않게.
  useLayoutEffect(() => {
    if (met || !here) return
    const look = () => {
      if (fits(0)) setMet(true)
    }
    look()
    const el = box?.current
    el?.addEventListener('scroll', look, { passive: true })
    window.addEventListener('resize', look)
    return () => {
      el?.removeEventListener('scroll', look)
      window.removeEventListener('resize', look)
    }
  }, [box, fits, here, met])

  // 다음 문단을 시작할 때
  useEffect(() => {
    if (!hasNext || saying !== null || paused) return
    const timer = window.setTimeout(
      () => {
        if (!fits(shown)) return setPaused(true)
        setSaying(shown)
      },
      shown === 0 ? FIRST_MS : BREATH_MS
    )
    return () => window.clearTimeout(timer)
  }, [hasNext, shown, saying, paused, fits])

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
      if (!fits(shown)) return
      setPaused(false)
      setSaying(shown)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [box, paused, fits, shown])

  // 처음부터 다 보일 때는 첫 번째로 가리키는 곳만 짚어 준다
  useEffect(() => {
    if (arrive || !here) return
    const first = latest.current.parts.flatMap(looksIn)[0]
    if (first) latest.current.onLook?.(first.look)
  }, [arrive, here])

  // 다음 문단으로 내려간다. 그 사이에 안 보이던 글이 있으면 한 화면만 — 읽지 않은 줄을 건너뛰지 않는다.
  const goOn = useCallback(() => {
    const el = box?.current
    if (!el) return
    const page = el.scrollTop + el.clientHeight - OVERLAP
    const next = partAt(met ? shown : 0)
    const to = next ? next.offsetTop - 12 : Infinity
    el.scrollTo?.({ top: Math.min(to, page), behavior: arrive ? 'smooth' : 'auto' })
    if (to > page || !hasNext) return
    setPaused(false)
    setSaying(shown)
  }, [arrive, box, hasNext, met, partAt, shown])
  const all = useCallback(() => {
    const { parts: every, onLook: point } = latest.current
    const left = every.slice(shown).flatMap(looksIn)[0]
    if (left) point?.(left.look)
    setSaying(null)
    setPaused(false)
    setSaid(every.length)
  }, [shown])
  return { said: shown, saying: arrive ? saying : null, paused, ahead: here && !met, goOn, all }
}
