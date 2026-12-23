// src/lib/tarot/inkDeck/types.ts
//
// 잉크로 그린 카드 한 장의 자료형. 그림은 이미지 파일이 아니라 "판을 어떻게 파는가"의 목록이고,
// press.ts 가 검은 판과 색 판 두 장으로 찍는다. 카드 한 장 = cards/<id>.ts 한 파일.

/** 카드 좌표계 — 모든 카드와 자리(spot)는 이 크기 위의 숫자다. */
export const INK_CARD_WIDTH = 600
export const INK_CARD_HEIGHT = 1000

/** 그림이 들어가는 창(테두리 안쪽). 이 아래는 카드 이름 띠다. */
export const INK_WINDOW = { x: 40, y: 40, w: 520, h: 844 } as const

export type InkTint = 'earth' | 'water' | 'fire' | 'wood' | 'metal'

type MinorRank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14
type MajorRank = 0 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | MinorRank

/** m0..m21 메이저 · w/c/s/p + 1..14 (에이스 1 … 10, 페이지 11, 나이트 12, 퀸 13, 킹 14). */
export type InkFaceId = `m${MajorRank}` | `${'w' | 'c' | 's' | 'p'}${MinorRank}`
export type InkCardId = InkFaceId | 'back'

/** [가운데 x, 가운데 y, 반너비, 반높이] — 카드 좌표계. */
export type InkSpot = readonly [cx: number, cy: number, rx: number, ry: number]

/**
 * 파는 순서 한 줄씩. 순서가 곧 겹치는 순서다.
 *
 *   line <w> <path>    펜 선
 *   white <w> <path>   검은 면에서 파낸 흰 선
 *   solid <w> <path>   검은 면 + 굵기 w 의 가장자리(0 = 없음)
 *   knock <path>       두 판 모두 비움
 *   clear <path>       검은 판만 비움
 *   tint <path>        색 판을 채움
 *   untint <path>      색 판만 비움
 *   text <size> <x> <y> <spacing> <ink|paper> <글자>
 *   tremor <n>         다음 줄부터의 손떨림 크기(기본 2.1)
 */
export type InkOpLine = string

/** 찍을 수 있는 그림 하나. 카드든 작은 삽화든 press.ts 는 이것만 본다. */
export interface InkDrawing {
  readonly tint: InkTint
  readonly seed: number
  readonly ops: readonly InkOpLine[]
  /** 그림 높이(너비는 늘 600). 없으면 카드 높이 1000. */
  readonly height?: number
}

export interface InkCard extends InkDrawing {
  readonly id: InkCardId
  /** 카드 아래에 인쇄되는 이름. 실물 덱처럼 영어 하나만 쓴다(화면의 카드 이름은 덱 데이터의 ko/en). */
  readonly name: string
  /** 그림에 실제로 보이는 것. 스크린리더용이자 리더 프롬프트의 근거다. */
  readonly alt: { readonly en: string; readonly ko: string }
  /** 빨간 연필이 동그라미 칠 수 있는 자리. 이름은 소문자와 붙임표만 쓰는 코드용 값이라 화면에 내지 않는다. */
  readonly spots: Readonly<Record<string, InkSpot>>
}

/** "해 볼 일 하나" 옆에 찍는 작은 삽화(600 × 296). */
export type InkPrintId = 'lamp' | 'phone' | 'page' | 'ships' | 'cup'

export interface InkPrint extends InkDrawing {
  readonly id: InkPrintId
  readonly alt: { readonly en: string; readonly ko: string }
  readonly height: number
}
