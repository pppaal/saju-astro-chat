// src/components/tarot/table/useOpening.ts
//
// 방금 뒤집은 카드를 보여 주는 동안. 상태 기계는 뒤집은 순간 이미 "읽기"로 넘어가 있고(그래야 카드가
// 넘어가는 사이에 리딩이 오기 시작한다), 화면만 잠깐 뒤집던 자리에 머문다.
// 되살린 테이블이나 앞 카드로 돌아간 것은 "뒤집은 것"이 아니라서 움직임이 없다.

import { useCallback, useEffect, useState } from 'react'
import type { TableState } from '@/lib/tarot/table/machine'

/** over = 넘어가고 그림이 떠오른다 · look = 다 나온 그림을 잠깐 본다 · null = 읽는다 */
export type Opening = 'over' | 'look' | null

export interface OpeningControl {
  readonly opening: Opening
  /** 기다리지 않고 눌렀다 → 그림을 바로 끝낸다. */
  readonly hurried: boolean
  /** 그림이 다 나왔다. */
  readonly drawn: () => void
  /** 누르면: 그림이 나오는 중이면 서두르고, 다 나왔으면 읽기로. */
  readonly goOn: () => void
}

const FIRST_LOOK_MS = 1500
const LOOK_MS = 1100
/** 그림을 끝내 못 그리는 기기에서도 리딩은 읽을 수 있어야 한다. */
const LONGEST_MS = 8000

export function useOpening(
  state: Pick<TableState, 'step' | 'turned'>,
  calm: boolean
): OpeningControl {
  const { step, turned } = state
  const [seen, setSeen] = useState({ step, turned })
  const [opening, setOpening] = useState<Opening>(null)
  const [hurried, setHurried] = useState(false)
  if (seen.step !== step || seen.turned !== turned) {
    const justTurned = seen.step === 'turn' && step === 'read' && turned > seen.turned
    setSeen({ step, turned })
    setOpening(justTurned && !calm ? 'over' : null)
    setHurried(false)
  }

  useEffect(() => {
    if (!opening) return
    const ms = opening === 'over' ? LONGEST_MS : turned === 1 ? FIRST_LOOK_MS : LOOK_MS
    const timer = window.setTimeout(() => setOpening(null), ms)
    return () => window.clearTimeout(timer)
  }, [opening, turned])

  const drawn = useCallback(() => setOpening((now) => (now === 'over' ? 'look' : now)), [])
  const goOn = useCallback(() => {
    setHurried(true)
    setOpening((now) => (now === 'look' ? null : now))
  }, [])
  return { opening, hurried, drawn, goOn }
}
