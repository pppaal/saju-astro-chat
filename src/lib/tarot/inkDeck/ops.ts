// src/lib/tarot/inkDeck/ops.ts
//
// 카드 파일의 한 줄(InkOpLine) → 파는 명령, 그리고 손떨림까지 입힌 점 목록. 캔버스가 필요 없다.

import { flattenPath, tremorField, type SubPath } from './path'
import type { InkDrawing, InkOpLine } from './types'

const DEFAULT_TREMOR = 2.1
/** 손떨림의 파장과 점 간격(카드 좌표). 덱 전체가 같은 손으로 보이도록 고정한다. */
const TREMOR_WAVELENGTH = 104
const POINT_STEP = 5

export type InkShapeKind = 'line' | 'white' | 'solid' | 'knock' | 'clear' | 'tint' | 'untint'

export interface InkShape {
  readonly kind: InkShapeKind
  /** 펜 굵기. 면만 있는 명령은 0. */
  readonly width: number
  readonly subs: readonly SubPath[]
}

export interface InkText {
  readonly kind: 'text'
  readonly size: number
  readonly x: number
  readonly y: number
  readonly spacing: number
  /** paper = 검은 면에서 글자를 파낸다. */
  readonly tone: 'ink' | 'paper'
  readonly words: string
}

export type BakedOp = InkShape | InkText

const PEN = new Set(['line', 'white', 'solid'])
const AREA = new Set(['knock', 'clear', 'tint', 'untint'])

function cutAt(s: string): [head: string, rest: string] {
  const i = s.indexOf(' ')
  return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)]
}

function numberIn(raw: string, line: InkOpLine): number {
  const n = Number(raw)
  if (raw === '' || !Number.isFinite(n)) throw new Error(`Bad ink op: ${line.slice(0, 60)}`)
  return n
}

/**
 * 한 걸음씩 나눠 할 수 있는 일. 그림 한 장을 한 번에 찍으면 느린 전화의 화면이 0.5초쯤 멈춰서,
 * 미리 찍어 둘 때는 조금씩 한다(components/tarot/table/pressed.ts).
 */
export type Steps<T> = Generator<void, T>

/** 남은 걸음을 한 번에 끝낸다. */
export function runThrough<T>(steps: Steps<T>): T {
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}

const cache = new WeakMap<InkDrawing, readonly BakedOp[]>()

export const bakeDrawing = (drawing: InkDrawing): readonly BakedOp[] =>
  runThrough(bakeSteps(drawing))

export function* bakeSteps(drawing: InkDrawing): Steps<readonly BakedOp[]> {
  const hit = cache.get(drawing)
  if (hit) return hit
  let warp = tremorField(drawing.seed, TREMOR_WAVELENGTH, DEFAULT_TREMOR)
  const shape = (kind: InkShapeKind, width: number, d: string): InkShape => ({
    kind,
    width,
    subs: flattenPath(d, POINT_STEP).map((s) => ({ closed: s.closed, pts: s.pts.map(warp) })),
  })
  const baked: BakedOp[] = []
  for (const line of drawing.ops) {
    const [kind, rest] = cutAt(line)
    if (PEN.has(kind)) {
      const [w, d] = cutAt(rest)
      baked.push(shape(kind as InkShapeKind, numberIn(w, line), d))
    } else if (AREA.has(kind)) {
      baked.push(shape(kind as InkShapeKind, 0, rest))
    } else if (kind === 'tremor') {
      warp = tremorField(drawing.seed, TREMOR_WAVELENGTH, numberIn(rest, line))
    } else if (kind === 'text') {
      const [size, x, y, spacing, tone, ...words] = rest.split(' ')
      baked.push({
        kind: 'text',
        size: numberIn(size, line),
        x: numberIn(x, line),
        y: numberIn(y, line),
        spacing: numberIn(spacing, line),
        tone: tone === 'paper' ? 'paper' : 'ink',
        words: words.join(' '),
      })
    } else {
      throw new Error(`Unknown ink op: ${line.slice(0, 60)}`)
    }
    yield
  }
  cache.set(drawing, baked)
  return baked
}
