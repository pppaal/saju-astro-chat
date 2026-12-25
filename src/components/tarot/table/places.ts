// src/components/tarot/table/places.ts
//
// 상 위의 자리. 화면 크기와 장수만 받는 순수 계산이라, 섞기 화면(카드가 날아와 앉는 곳)과
// 읽기 화면(카드가 커지는 곳)이 서로의 코드를 몰라도 같은 자리를 쓴다. 단위는 CSS px, x·y 는 카드 가운데.

import { isTwoWay } from '@/lib/tarot/table/seats'
import type { Seat } from '@/lib/tarot/table/types'

export interface Place {
  readonly x: number
  readonly y: number
  /** 카드 폭. 높이는 언제나 w / 0.6. */
  readonly w: number
  /** 기울기(도). */
  readonly r: number
}

/** seats = 자리에 놓는 동안 · open = 뒤집고 읽는 동안 · row = 답 위의 한 줄 */
export type TableView = 'seats' | 'open' | 'row'

export interface TableSize {
  readonly width: number
  readonly height: number
  /** 화면이 눕힌 전화만큼 낮은가. height 는 쿠키 안내가 가린 만큼 빠져 있어, 화면 높이로 따로 잰다. */
  readonly lying?: boolean
  /** 손님이 글자를 키운 배수. 1.6 이면 카드를 줄여 글에 자리를 내준다. */
  readonly letters?: number
}

/** 크기를 재기 전에 잠깐 쓰는 값. */
export const PHONE: TableSize = { width: 390, height: 780 }

export const cardHeight = (w: number): number => w / 0.6

/** 눕힌 전화. css 는 (min-width: 560px) and (max-height: 479px). */
export const LYING = '(min-width: 560px) and (max-height: 479px)'
export const isLying = ({ width, height, lying }: TableSize): boolean =>
  lying ?? (width >= 560 && height < 480)
/** 넓은 화면. css 는 (min-width: 900px) and (min-height: 480px). */
export const isDesk = (size: TableSize): boolean => size.width >= 900 && !isLying(size)
export const isSmall = ({ height }: TableSize): boolean => height < 640
/** 카드가 왼쪽, 글이 오른쪽에 오는 화면. */
export const isBeside = (size: TableSize): boolean => isDesk(size) || isLying(size)
/** 위쪽 줄의 높이. */
export const barHeight = (size: TableSize): number => (isDesk(size) ? 64 : 48)
/** 카드가 놓이는 폭. 글이 오른쪽에 오는 화면에서는 왼쪽 절반 남짓만 쓴다. */
export const tableWidth = (size: TableSize): number =>
  isBeside(size) ? size.width * 0.55 : size.width

/** 두 갈래 질문이면 "결정을 가르는 것"이 둘 사이 가운데에 놓인다. 순서(뽑고 읽는 차례)는 그대로다. */
export function columnOf(index: number, seats: readonly Pick<Seat, 'id'>[]): number {
  return isTwoWay(seats) ? [0, 2, 1][index] : index
}

function seatPlace(i: number, seats: readonly Pick<Seat, 'id'>[], size: TableSize): Place {
  const n = seats.length
  const desk = isDesk(size)
  const lying = isLying(size)
  const small = isSmall(size)
  const cx = tableWidth(size) / 2
  const col = columnOf(i, seats)
  const top = barHeight(size)
  if (n > 3) {
    const step = Math.min(desk ? 96 : 68, (Math.min(tableWidth(size), 760) - 20) / n)
    const w = Math.min(desk ? 84 : small ? 52 : 58, step - 7)
    return {
      x: cx + (col - (n - 1) / 2) * step,
      y: top + (desk ? 34 : 14) + cardHeight(w) / 2,
      w,
      r: i % 2 ? 0.8 : -0.8,
    }
  }
  const w = desk ? Math.min(132, (size.height - 300) * 0.3) : lying ? 58 : small ? 72 : 92
  const gap = desk || lying ? 46 : Math.min(30, (tableWidth(size) - 24 - w * 3) / 3)
  return {
    x: cx + (col - (n - 1) / 2) * (w + gap),
    y: top + (desk ? 30 : 10) + cardHeight(w) / 2,
    w,
    r: [-1.2, 0.4, 1.4][col],
  }
}

/** 자리와 그 이름표(석 장까지만 있다) 아래에서 글이 시작되는 높이. */
export function underSeats(seats: readonly Pick<Seat, 'id'>[], size: TableSize): number {
  const { y, w } = seatPlace(0, seats, size)
  return y + cardHeight(w) / 2 + (seats.length > 3 ? 12 : isDesk(size) ? 62 : 46)
}

/** 열어 놓은 카드 위에 서는 자리 이름의 높이. */
const titleRoom = (size: TableSize, reading: boolean): number =>
  isDesk(size) ? 48 : (reading || isLying(size) ? 29 : 34) * (size.letters ?? 1)

function openPlace(i: number, at: number, reading: boolean, size: TableSize): Place {
  const desk = isDesk(size)
  const small = isSmall(size)
  const { width: W, height: H } = size
  const bar = barHeight(size)
  const cx = tableWidth(size) / 2
  if (isBeside(size)) {
    const h = Math.min(H - bar - (desk ? 110 : 46), 660)
    const w = h * 0.6
    const y = bar + (desk ? 66 : 34) + h / 2
    if (i < at) return { x: -w * (0.1 + (at - i - 1) * 0.7), y, w, r: -1.2 }
    return { x: cx + (i - at) * 20, y: y + (i - at) * 5, w, r: (i - at) * 1.6 }
  }
  // 전화에서는 읽는 동안 카드가 작아져 글에 자리를 내준다.
  const { letters = 1 } = size
  const top = bar + titleRoom(size, reading) + (reading ? 5 : 6)
  // 키운 글자는 줄도 더 늘어난다. 그래서 배수보다 조금 더 비워 둔다.
  const room = Math.max(120, H - top - (small ? 176 : 188) * letters ** 1.5)
  const h = reading
    ? Math.max(188 / letters, Math.min(360, (H * (small ? 0.37 : 0.4)) / letters))
    : Math.min(room, (W * 0.74) / 0.6)
  const y = top + (reading ? 0 : (room - h) * 0.4) + h / 2
  const w = h * 0.6
  const gap = Math.max(24, (W - w) / 2 - 24)
  return { x: cx + (i - at) * (w + gap), y, w, r: 0 }
}

function rowPlace(i: number, seats: readonly Pick<Seat, 'id'>[], size: TableSize): Place {
  const n = seats.length
  const desk = isDesk(size)
  const H = size.height
  const full = desk ? 460 : size.width - 40
  // 넓은 화면의 답은 가운데 1040px 안에 두 칸 — 왼쪽 칸(460px)이 카드 줄이다.
  const left = desk ? (size.width - Math.min(size.width - 80, 1040)) / 2 : 20
  const cx = left + full / 2
  const top = barHeight(size) + (desk ? 60 : 12)
  const col = columnOf(i, seats)
  if (n === 1) {
    const w = desk ? 230 : Math.min(150, H * 0.19)
    return { x: cx, y: top + cardHeight(w) / 2, w, r: 0 }
  }
  if (n <= 5) {
    const gap = n <= 3 ? 16 : 8
    const most = n <= 3 ? (desk ? 142 : H * (isSmall(size) ? 0.165 : 0.18)) : 84
    const w = Math.min((full - 32) / Math.max(n, 3), most)
    return { x: cx + (col - (n - 1) / 2) * (w + gap), y: top + cardHeight(w) / 2, w, r: 0 }
  }
  const w = Math.min((full - 30) / 4, 72)
  const second = i >= 4
  const inRow = second ? i - 4 - (n - 5) / 2 : i - 1.5
  const y = top + cardHeight(w) / 2 + (second ? cardHeight(w) + 10 : 0)
  return { x: cx + inRow * (w + 10), y, w, r: 0 }
}

/** 같은 판이라도 지금 무엇을 하고 있는지에 따라 자리가 달라진다. */
export interface Moment {
  /** open: 지금 보는 카드. */
  readonly at?: number
  /** open: 앞면을 읽는 중인가. */
  readonly reading?: boolean
}

/** i번째 카드(뽑은 차례)가 있을 곳. */
export function placeOf(
  i: number,
  view: TableView,
  seats: readonly Pick<Seat, 'id'>[],
  size: TableSize,
  { at = 0, reading = false }: Moment = {}
): Place {
  if (view === 'seats') return seatPlace(i, seats, size)
  if (view === 'open') return openPlace(i, at, reading, size)
  return rowPlace(i, seats, size)
}

/** 답 위의 줄에서 왼쪽 위부터 차례로, 몇 번째로 뽑은 카드인지. */
export const rowOrder = (seats: readonly Pick<Seat, 'id'>[], size: TableSize): number[] =>
  seats
    .map((_, i) => ({ i, at: rowPlace(i, seats, size) }))
    .sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x)
    .map(({ i }) => i)

/** 열어 놓은 카드 위의 제목과 아래의 글이 시작되는 높이. */
export function aroundCard({ y, w }: Place, size: TableSize, reading: boolean) {
  const half = cardHeight(w) / 2
  return {
    title: y - half - titleRoom(size, reading),
    words: y + half + (reading ? 12 : isSmall(size) ? 10 : 18),
  }
}
