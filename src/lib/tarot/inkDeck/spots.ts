// src/lib/tarot/inkDeck/spots.ts
//
// 빨간 연필 동그라미. 리더는 자리 *이름*만 돌려주고(좌표를 지어내지 못하게), 위치는 여기서 찾는다.
// 목록에 없는 이름이면 아무것도 그리지 않는다.

import { smoothLine, type Point } from './path'
import type { InkCard, InkSpot } from './types'

/** "Raised hand" · "raised_hand" → "raised-hand". 모델이 표기를 조금 바꿔도 같은 자리를 찾게. */
export function spotKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-')
}

export function findSpot(card: Pick<InkCard, 'spots'>, name: string): InkSpot | null {
  const key = spotKey(name)
  return Object.prototype.hasOwnProperty.call(card.spots, key) ? card.spots[key] : null
}

/** 손으로 그린 동그라미의 path(카드 좌표). 시작과 끝이 살짝 어긋나 있다. */
export function circlePath(spot: InkSpot): string {
  const [cx, cy, rx, ry] = spot
  const pts: Point[] = []
  for (let i = 0; i <= 17; i++) {
    const a = -2.2 + i * 0.43
    const k = 1.05 - i * 0.009 + 0.03 * Math.sin(i * 1.7)
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k + i * 0.5])
  }
  return smoothLine(pts)
}

/** 뒤집힌 카드에서 보이는 자리(카드를 180도 돌린 것과 같다). */
export function flipSpot([cx, cy, rx, ry]: InkSpot): InkSpot {
  return [600 - cx, 1000 - cy, rx, ry]
}
