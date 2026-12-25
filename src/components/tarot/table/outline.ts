// src/components/tarot/table/outline.ts
//
// 손으로 그은 카드 모양 테두리. 빈 자리의 점선과, 다음 카드가 놓일 자리의 붉은 선이 같은 선을 쓴다.

import { flattenPath, tremorField } from '@/lib/tarot/inkDeck/path'
import { cardHeight } from './places'

const kept = new Map<string, string>()

/** @param seed 자리 번호. 자리마다 손떨림이 다르고, 같은 자리는 언제나 같은 선이다. */
export function cardOutline(seed: number, w: number): string {
  const key = `${seed} ${w}`
  const known = kept.get(key)
  if (known) return known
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
  const line = `M${points.join('L')}Z`
  kept.set(key, line)
  return line
}
