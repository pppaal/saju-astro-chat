// src/components/tarot/table/props.ts
//
// 모든 화면이 같은 것을 받는다. 화면은 상태를 보고 그리고, 누르면 send 로 사건을 보낸다 —
// 요청 · 저장 · 이어 하기는 useTable 이 하므로 화면에서 서버를 부르지 않는다.

import type { TableEvent, TableState } from '@/lib/tarot/table/machine'
import type { TableLang } from '@/lib/tarot/table/types'
import type { Pile } from './pile'
import type { Place, TableSize } from './places'
import type { Opening } from './useOpening'

/** 답 위의 카드 줄. 카드들을 잇는 말을 듣는 동안 조금씩 바뀐다. */
export interface RowShow {
  /** 지금까지 이름을 부른 카드와, 그 카드를 읽을 때 짚었던 곳. 거기에 다시 동그라미를 그린다. */
  readonly spots: ReadonlyMap<number, string>
}

export interface ScreenProps {
  readonly state: TableState
  readonly send: (event: TableEvent) => void
  /** 화면 글의 언어. 리더가 쓴 글은 state.readerLang 이다. */
  readonly lang: TableLang
  readonly signedIn: boolean
  /** 상의 크기(px). 재기 전에는 null. */
  readonly size: TableSize | null
  /** 움직임을 줄여 달라고 한 사람. 움직임 없이 바로 끝 모습으로. */
  readonly calm: boolean
  /** 아직 고르지 않은 뒷면 더미. 첫 화면부터 다 고를 때까지의 화면이 모양을 정한다. */
  readonly pile: Pile
  /** 방금 뒤집은 카드가 넘어가고 그림이 떠오르는 중인가. 그동안은 글이 기다린다. */
  readonly opening: Opening
  /** 첫 카드를 뒤집는다 — 크레딧이 쓰인다. 두 번째부터는 쓰이지 않는다. */
  readonly turnNext: () => void
  /** 실패한 리딩을 같은 카드로 다시. */
  readonly tryAgain: () => void
  /** 섞기 화면이 CHOOSE 를 보내기 직전에: n번째 카드가 지금 있던 곳. Stage 가 거기서부터 날려 앉힌다. */
  readonly cameFrom: (index: number, place: Place) => void
  /** 지금 보는 카드의 이 자리에 빨간 동그라미. null 이면 지운다. 카드가 바뀌면 저절로 지워진다. */
  readonly pointAt: (spot: string | null) => void
  /** 답 화면이 카드 줄에 보여 줄 것. 화면을 떠날 때 null 로 되돌린다. */
  readonly showRow: (row: RowShow | null) => void
}
