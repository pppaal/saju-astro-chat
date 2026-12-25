// src/components/tarot/table/pile.ts
//
// 뒤집어 놓은 78장의 움직임. DOM 도 캔버스도 모르는 계산이라 화면 없이 시험할 수 있다.
// 그리기는 pilePaint.ts, 화면에 붙이는 일은 PileCanvas.tsx 가 한다. 단위는 CSS px · 초 · 라디안.
//
// 카드마다 번호(0..77)가 있고, 그 번호가 TableState.picks 의 "자리"다. 뒷면의 이름일 뿐이라
// 무슨 카드가 나올지와는 상관없다(카드는 서버가 뽑는다).

import { DECK_PLACES } from '@/lib/tarot/table/machine'
import {
  isBeside,
  isDesk,
  isLying,
  isSmall,
  tableWidth,
  type Place,
  type TableSize,
} from './places'

/** 화면이 더미에게 내준 네모(상 왼쪽 위가 0,0). */
export interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export type PileShape =
  /** 보이지 않는다. */
  | 'gone'
  /** 한 덱으로 포개져 있다. */
  | 'deck'
  /** 상 위에 흩어져 있다. */
  | 'loose'
  /** 떼기를 기다리는 높은 덱. */
  | 'cut'
  /** 부챗살. 왼쪽부터 차례대로 겹친다. */
  | 'fan'
  /** 상 아래로 내려가는 중. */
  | 'leave'

export interface PileCard {
  readonly id: number
  x: number
  y: number
  a: number
  vx: number
  vy: number
  va: number
  tx: number
  ty: number
  ta: number
  /** true = 갈 곳으로 끌려간다. false = 손에 밀린 대로 미끄러진다. */
  homing: boolean
  /** 떠나기 전에 기다릴 시간. 카드가 한 장씩 차례로 움직이게 한다. */
  wait: number
  /** 들려 있는 정도 0..1. */
  up: number
  /** 더미 카드 크기에 곱하는 배율. 자리에서 돌아오는 카드만 1 이 아니다. */
  zoom: number
  /** 자리에 놓여 있어 더미에는 없다. */
  out: boolean
  /** 떼려고 손에 쥔 윗부분. */
  held: boolean
  /** 손에 밀리는 정도. */
  readonly give: number
  /** 덱이 자로 잰 듯 가지런하지 않게 하는 값 셋. */
  readonly u: number
  readonly v: number
  readonly n: number
}

/** 흩어 놓을 자리. x·y 는 카드 가운데가 머무는 네모다. */
export interface PileRegion {
  readonly x0: number
  readonly x1: number
  readonly y0: number
  readonly y1: number
  /** 낱장의 폭. */
  readonly w: number
  /** 카드가 쓰는 상의 폭(넓은 화면에서는 왼쪽 절반 남짓). */
  readonly across: number
  /** 아래쪽 끝(단추 줄의 위). */
  readonly bottom: number
  /** 부챗살이 양쪽 끝에 남기는 폭. */
  readonly margin: number
}

interface Spring {
  at: number
  to: number
  speed: number
}

const spring = (at: number): Spring => ({ at, to: at, speed: 0 })

function pull(s: Spring, k: number, z: number, dt: number, near: number): boolean {
  s.speed += ((s.to - s.at) * k - s.speed * z) * dt
  s.at += s.speed * dt
  if (Math.abs(s.to - s.at) > near || Math.abs(s.speed) > near * 10) return true
  s.at = s.to
  s.speed = 0
  return false
}

const set = (s: Spring, to: number, now: boolean) => {
  s.to = to
  if (now) {
    s.at = to
    s.speed = 0
  }
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
const DEG = Math.PI / 180

/** 이보다 적게 움직였으면 끌기가 아니라 누르기다. */
const TAP = 9
/** 부챗살에서 이만큼 위아래로 당기면 한 장이 뽑힌다. */
const PULL_OUT = 34
/** 뗀 부분을 이만큼 옮겨야 정말 뗀 것이다. */
const REAL_CUT = 46
/** 이만큼 섞으면 "됐다"고 본다. */
export const WELL_MIXED = 700
/** 이만큼 섞을 때마다 한 장이 위로 올라오고, 종이가 한 번 스친다(px). */
const BRUSH = 26
const LEAVE_SECONDS = 1.3

export const looseWidth = (size: TableSize): number =>
  isDesk(size) ? 104 : isLying(size) ? 50 : isSmall(size) ? 64 : 80

/** 미리 찍어 둘 그림의 폭: 덱이 가장 클 때와, 첫 화면에 펼쳐 둔 카드가 가장 클 때. */
export const bigWidth = (size: TableSize): number => (isDesk(size) ? 292 : 164)
export const starWidth = (size: TableSize): number => (isDesk(size) ? 340 : 190)

/** top = 글(또는 자리 이름표)의 아래 끝, bottom = 단추 줄의 위 끝. */
export function pileRegion(size: TableSize, top: number, bottom: number): PileRegion {
  const w = looseWidth(size)
  const beside = isBeside(size)
  const across = tableWidth(size)
  // 어느 쪽으로 누워도 이름표에 닿지 않는다(카드 대각선의 절반).
  const y0 = top + w * 0.98
  return {
    w,
    across,
    bottom,
    margin: w * (beside ? 2.1 : 1.25),
    x0: w * (beside ? 0.95 : 0.36),
    x1: across - w * (beside ? 1.05 : 0.36),
    y0,
    y1: Math.max(y0 + 60, bottom - w * 0.62),
  }
}

/** 손을 뗐을 때 일어난 일. */
export type HandDone = { readonly take: number } | { readonly cut: true } | null

interface Hand {
  readonly x0: number
  readonly y0: number
  x: number
  y: number
  far: number
  /** 부챗살에서 위아래로 당긴 거리를 재는 기준. */
  level: number
  /** 떼려고 쥔 카드들의 처음 자리. */
  grip: Map<PileCard, readonly [number, number]> | null
}

export class Pile {
  readonly cards: readonly PileCard[]
  /** 아래에서 위로 쌓인 순서. 부챗살에서는 왼쪽에서 오른쪽. */
  order: PileCard[]
  shape: PileShape = 'gone'
  region: PileRegion | null = null
  /** 들려 있는 카드. */
  hover: number | null = null
  /** 손으로 섞은 거리. */
  stirred = 0
  /** 그릴 준비가 됐는가. 캔버스가 없는 곳에서는 언제나 false — 화면은 움직임을 기다리지 않는다. */
  alive = false
  calm = false
  /** 움직일 것이 생겼다. PileCanvas 가 다음 프레임부터 다시 그린다. */
  onWake: (() => void) | null = null
  /** 손이 카드를 스쳤다: 섞는 동안에는 조금마다, 부챗살에서는 다음 카드로 넘어갈 때마다. */
  onBrush: (() => void) | null = null

  /** 지금 카드 폭. */
  readonly width = spring(80)
  /** 나타나는 정도 0..1. */
  readonly seen = spring(0)
  /** 첫 화면에서 덱 옆에 펼쳐 둔 카드 한 장. turn 1 = 앞면, 0 = 뒷면. */
  readonly star = {
    shown: false,
    x: spring(0),
    y: spring(0),
    w: spring(100),
    a: spring(0),
    turn: spring(1),
  }

  private hand: Hand | null = null
  private cutting = false
  private leaving = 0
  private sinceSwap = 0

  constructor(private readonly random: () => number = Math.random) {
    this.cards = Array.from({ length: DECK_PLACES }, (_, id) => ({
      id,
      x: 0,
      y: 0,
      a: 0,
      vx: 0,
      vy: 0,
      va: 0,
      tx: 0,
      ty: 0,
      ta: 0,
      homing: true,
      wait: 0,
      up: 0,
      zoom: 1,
      out: false,
      held: false,
      give: 0.45 + random() * 0.55,
      u: random(),
      v: random(),
      n: random(),
    }))
    this.order = [...this.cards]
  }

  /** 그림이 준비됐다. 그때까지 정해 둔 자리에서 스르르 나타난다. */
  ready(): void {
    this.alive = true
    if (!this.calm && this.shape !== 'gone') this.seen.at = 0
    this.wake()
  }

  /** 펼쳐 둔 카드의 그림이 (덱보다 조금 늦게) 준비됐다. 덱 위로 비쳐 나타나지 않고, 덱에서 나와 뒤집힌다. */
  starReady(): void {
    if (!this.calm && this.star.shown) {
      this.starOnDeck()
      // 아직 나타나던 중이면 마저 나타난다. 덱에서 나온 홑장은 뒤가 비쳐 보인다.
      set(this.seen, 1, true)
    }
    this.wake()
  }

  // ── 모양 ───────────────────────────────────────────────────────────────────

  /** 첫 화면: 덱과, 그 옆에 앞면이 보이는 카드 한 장. */
  start(box: Box, beside: boolean): void {
    if (box.height < 84 || box.width < 84) return this.vanish()
    const room = box.height
    const w = beside
      ? Math.min(box.width * 0.4, (room - 56) * 0.6, 340)
      : Math.min(190, Math.max(56, (room - 26) * 0.6))
    const y = box.y + room / 2
    const away = this.shape === 'gone' || this.shape === 'leave'
    const deckX = box.x + box.width * 0.32
    this.deckAt(deckX, y + (beside ? w * 0.09 : 8), w * 0.86, -8, false, away)
    this.placeStar(box.x + box.width * (beside ? 0.62 : 0.64), y - 2, w, 4.5, 1, away)
  }

  /** 되묻는 화면: 펼쳐 둔 카드가 뒤집혀 덱으로 돌아간다. */
  join(box: Box, beside: boolean): void {
    if (box.height < 66 || box.width < 66) return this.vanish()
    const room = box.height
    const w = beside
      ? Math.min(box.width * 0.3, (room - 40) * 0.5, 240)
      : Math.min((room - 24) * 0.58, 128)
    const x = box.x + box.width / 2
    const y = box.y + room / 2
    const away = this.shape === 'gone' || this.shape === 'leave'
    this.deckAt(x, y + 2, w, -3, false, away)
    if (this.star.shown) this.placeStar(x, y - 4, w, -3, 0, away)
  }

  /** 섞는 화면의 자리가 정해졌다. 이미 펼쳐 놓은 뒤에 바뀌면 같은 모양 그대로 새 자리에 맞춘다. */
  lay(region: PileRegion): void {
    const was = this.region
    this.region = region
    if (!was || (Object.keys(region) as (keyof PileRegion)[]).every((k) => was[k] === region[k])) {
      return
    }
    if (this.shape === 'cut') this.gather()
    else if (this.shape === 'fan') this.spread()
    else if (this.shape === 'loose') this.refit(was, region)
  }

  /** 상 위에 흩어 놓는다. */
  mix(): void {
    const R = this.table()
    if (!R) return
    this.shape = 'loose'
    this.cutting = false
    this.stirred = 0
    set(this.width, R.w, this.still)
    const cols = Math.max(
      5,
      Math.round(Math.sqrt(((DECK_PLACES * (R.x1 - R.x0)) / (R.y1 - R.y0)) * 1.5))
    )
    const rows = Math.ceil(DECK_PLACES / cols)
    const spots = this.cards.map((_, i) => ({
      x: R.x0 + (((i % cols) + 0.5 + this.off(1.1)) / cols) * (R.x1 - R.x0),
      y: R.y0 + ((Math.floor(i / cols) + 0.5 + this.off(1.1)) / rows) * (R.y1 - R.y0),
      key: this.random(),
    }))
    spots.sort((a, b) => a.key - b.key)
    this.order.forEach((c, i) => {
      this.send(c, spots[i].x, spots[i].y, this.off(2.7), (DECK_PLACES - 1 - i) * 0.0055)
    })
    this.settleOrRun()
  }

  /** 떼기 좋게 높은 덱으로 모은다. */
  gather(deg = -2): void {
    const R = this.table()
    if (!R) return
    const top = R.y0 - R.w * 0.9
    const w = Math.min(R.w * 1.7, (R.bottom - top) * 0.5)
    this.cutting = false
    this.deckAt(R.across / 2, (top + R.bottom) / 2 + 4, w, deg, true, false)
  }

  /** 부챗살로 편다. */
  spread(): void {
    const R = this.table()
    if (!R) return
    const span = R.across - R.margin
    const radius = Math.max(span * 0.95, 360)
    const half = Math.asin(Math.min(1, span / 2 / radius))
    const y = Math.min(R.y0 + R.w * 0.42 + 22, R.bottom - R.w * 1.5)
    this.shape = 'fan'
    this.cutting = false
    set(this.width, R.w, this.still)
    this.order.forEach((c, i) => {
      const a = (i / (DECK_PLACES - 1) - 0.5) * 2 * half
      this.send(
        c,
        R.across / 2 + Math.sin(a) * radius,
        y + (1 - Math.cos(a)) * radius,
        a,
        i * 0.006
      )
    })
    this.settleOrRun()
  }

  /** 상 아래로 내려간다. */
  leave(): void {
    this.star.shown = false
    this.hover = null
    this.hand = null
    if (this.shape === 'gone' || this.shape === 'leave') return
    if (this.still || !this.region) return this.vanish()
    const { across, bottom } = this.region
    this.shape = 'leave'
    this.leaving = LEAVE_SECONDS
    for (const c of this.cards) {
      const x = c.x + (c.x - across / 2) * 0.5
      this.send(c, x, bottom + 330 + c.v * 160, c.a + (c.u - 0.5), c.n * 0.16)
    }
    this.wake()
  }

  vanish(): void {
    this.star.shown = false
    this.hover = null
    this.hand = null
    this.shape = 'gone'
    set(this.seen, 0, true)
    this.wake()
  }

  /**
   * 자리에 놓인 카드들. 새로 놓인 카드는 더미에서 빠지고, 빠져나온 카드는 있던 자리에서 더미로 돌아온다.
   */
  placed(ids: readonly number[], wasAt: (id: number) => Place | undefined): void {
    const R = this.region
    for (const c of this.cards) {
      const out = ids.includes(c.id)
      if (out === c.out) continue
      c.out = out
      c.up = 0
      const from = out ? undefined : wasAt(c.id)
      if (!R || out || !from || this.still) continue
      c.x = from.x
      c.y = from.y
      c.a = from.r * DEG
      c.vx = c.vy = c.va = 0
      c.zoom = from.w / (this.width.at || 1)
      c.wait = 0
      if (this.shape === 'loose') {
        const x = R.x0 + this.random() * (R.x1 - R.x0)
        const y = R.y0 + this.random() * (R.y1 - R.y0)
        this.send(c, x, y, this.off(2), 0)
        this.raise(c)
      }
    }
    this.wake()
  }

  // ── 손 ─────────────────────────────────────────────────────────────────────

  /** 손가락(또는 마우스 단추)을 댔다. */
  press(x: number, y: number): void {
    if (this.cutting || !this.open) return
    this.hand = { x0: x, y0: y, x, y, far: 0, level: y, grip: null }
    this.hover = this.shape === 'cut' ? null : this.at(x, y)
    this.wake()
  }

  /** 댄 채로 움직였다. 부챗살에서 한 장을 당겨 뽑으면 그 번호가 돌아온다. */
  drag(x: number, y: number, seconds: number): HandDone {
    const hand = this.hand
    if (!hand) return null
    const dx = x - hand.x
    const dy = y - hand.y
    hand.far += Math.hypot(dx, dy)
    if (hand.far < TAP) return null
    if (this.shape === 'cut') this.lift(hand, x, y)
    else if (this.shape === 'fan') {
      if (Math.abs(dy) < Math.abs(dx)) hand.level = y
      if (Math.abs(y - hand.level) > PULL_OUT && this.hover !== null) {
        const take = this.hover
        this.hand = null
        return { take }
      }
      const near = this.inFan(x)
      if (near !== this.hover) this.onBrush?.()
      this.hover = near
    } else if (this.shape === 'loose' && !this.calm) this.stir(x, y, dx, dy, seconds)
    hand.x = x
    hand.y = y
    this.wake()
    return null
  }

  /** 손을 뗐다. */
  release(): HandDone {
    const hand = this.hand
    this.hand = null
    if (!hand) return null
    const tapped = hand.far < TAP
    if (this.shape === 'cut') {
      if (tapped) return this.cutAt(0.4 + this.random() * 0.2)
      if (Math.hypot(hand.x - hand.x0, hand.y - hand.y0) > REAL_CUT && hand.grip) {
        return { cut: true }
      }
      this.letGo(hand)
      return null
    }
    const take = tapped ? (this.shape === 'fan' ? this.hover : this.at(hand.x0, hand.y0)) : null
    if (this.shape !== 'fan') this.hover = null
    this.wake()
    return take === null ? null : { take }
  }

  /** 전화가 오거나 해서 손짓이 끊겼다. 아무것도 뽑지 않는다. */
  cancel(): void {
    const hand = this.hand
    this.hand = null
    if (hand) this.letGo(hand)
    if (this.shape !== 'fan') this.hover = null
    this.wake()
  }

  /** 누르지 않은 마우스가 지나간다. null 이면 더미 밖이다. */
  look(at: { readonly x: number; readonly y: number } | null): void {
    if (this.hand || this.shape === 'cut' || !this.open) return
    const R = this.region
    const above = R && at ? at.y > R.y0 - R.w : false
    this.point(at && (this.shape !== 'fan' || above) ? this.at(at.x, at.y) : null, false)
  }

  /** 글쇠로 한 장을 가리킨다. 흩어진 더미에서는 가리킨 카드가 맨 위로 올라와 보인다. */
  point(id: number | null, raise = true): void {
    if (id === this.hover) return
    this.hover = id
    const card = id === null ? undefined : this.cards[id]
    if (card && raise && this.shape === 'loose') this.raise(card)
    this.wake()
  }

  /** 덱을 이만큼(0..1) 떼어 쥔다. */
  cutAt(share: number): HandDone {
    if (this.shape !== 'cut' || this.cutting) return null
    this.hold(clamp(share, 0.15, 0.85))
    return { cut: true }
  }

  /** 뗀 부분을 옆으로 옮긴다. 잠시 뒤 slipUnder 를 부른다. */
  setAside(): void {
    if (this.shape !== 'cut') return
    this.cutting = true
    const shift = this.width.to * 1.12
    const x = (this.region?.across ?? 0) / 2 + shift
    for (const c of this.cards) if (c.held) c.tx = x
    this.settleOrRun()
  }

  /** 뗀 부분이 아래로 들어간다. */
  slipUnder(): void {
    if (this.shape !== 'cut') return
    this.order = [...this.order.filter((c) => c.held), ...this.order.filter((c) => !c.held)]
    this.gather(2)
    this.cutting = true
  }

  // ── 묻기 ───────────────────────────────────────────────────────────────────

  /** 그 카드가 지금 있는 곳. Stage 가 여기서부터 날려 자리에 앉힌다. */
  placeOf(id: number): Place {
    const c = this.cards[id]
    const deg = (((c.a / DEG + 180) % 360) + 360) % 360
    return { x: c.x, y: c.y, w: this.width.at * c.zoom * (1 + c.up * 0.1), r: deg - 180 }
  }

  /** 아직 더미에 있는 카드, 왼쪽부터. */
  line(): number[] {
    const left = this.order.filter((c) => !c.out)
    if (this.shape !== 'fan') left.sort((a, b) => a.tx - b.tx || a.id - b.id)
    return left.map((c) => c.id)
  }

  /** 아무 데나 몇 장. 위쪽에 있어 눈에 보이는 카드에서 먼저 고른다. */
  some(count: number): number[] {
    const free = this.order.filter((c) => !c.out)
    const from = this.shape === 'loose' ? free.slice(-Math.max(20, count)) : free
    const ids: number[] = []
    while (ids.length < count && from.length > 0) {
      ids.push(from.splice(Math.floor(this.random() * from.length), 1)[0].id)
    }
    return ids
  }

  /** 이웃한 카드들이 한 장이 빠진 자리로 살짝 흔들린다. */
  nudge(id: number): void {
    if (this.shape !== 'loose' || this.still) return
    const from = this.cards[id]
    const reach = this.width.at
    for (const c of this.cards) {
      const rx = c.x - from.x
      const ry = c.y - from.y
      const d = Math.hypot(rx, ry)
      if (c.out || c === from || d >= reach || c.wait > 0) continue
      const push = (1 - d / reach) * 60
      c.homing = false
      c.vx += (rx / (d || 1)) * push
      c.vy += (ry / (d || 1)) * push - 10
      c.va += (c.u - 0.5) * 0.9
    }
    this.wake()
  }

  /** 이 자리에 있는 카드. 부챗살에서는 가장 가까운 카드다. */
  at(x: number, y: number): number | null {
    if (this.shape === 'fan') return this.inFan(x)
    const w = this.width.at
    const h = w / 0.6
    for (let i = this.order.length - 1; i >= 0; i--) {
      const c = this.order[i]
      if (c.out) continue
      const cos = Math.cos(-c.a)
      const sin = Math.sin(-c.a)
      const [dx, dy] = [x - c.x, y - c.y]
      const u = dx * cos - dy * sin
      const v = dx * sin + dy * cos
      if (Math.abs(u) < w / 2 && Math.abs(v) < h / 2) return c.id
    }
    return null
  }

  // ── 시간 ───────────────────────────────────────────────────────────────────

  /** dt 초만큼 움직인다. 아직 움직이고 있으면 true. */
  step(dt: number): boolean {
    const parts = Math.max(1, Math.ceil(dt * 60 - 0.01))
    let moving = false
    for (let i = 0; i < parts; i++) moving = this.tick(dt / parts)
    return moving
  }

  private tick(dt: number): boolean {
    let moving = pull(this.width, 130, 21, dt, 0.1)
    moving = pull(this.seen, 60, 16, dt, 0.01) || moving
    if (this.star.shown) {
      const { x, y, w, a, turn } = this.star
      for (const s of [x, y, w]) moving = pull(s, 90, 18, dt, 0.1) || moving
      moving = pull(a, 90, 18, dt, 0.002) || moving
      moving = pull(turn, 70, 16, dt, 0.004) || moving
    }
    if (this.shape === 'gone') return false
    if (this.shape === 'leave') {
      this.leaving -= dt
      if (this.leaving <= 0) {
        this.vanish()
        return false
      }
      moving = true
    }
    for (const c of this.cards) moving = this.moveCard(c, dt) || moving
    return moving
  }

  private moveCard(c: PileCard, dt: number): boolean {
    let moving = false
    const up = c.id === this.hover ? 1 : 0
    if (Math.abs(c.up - up) > 0.02) {
      c.up += (up - c.up) * Math.min(1, dt * 16)
      moving = true
    } else c.up = up
    if (c.out) return moving
    if (Math.abs(c.zoom - 1) > 0.01) {
      c.zoom += (1 - c.zoom) * Math.min(1, dt * 9)
      moving = true
    } else c.zoom = 1
    if (c.wait > 0) {
      c.wait -= dt
      return true
    }
    if (!c.homing) return this.slide(c, dt) || moving
    const [k, z] = c.held ? [420, 36] : PULL[this.shape]
    c.vx += (-(c.x - c.tx) * k - c.vx * z) * dt
    c.vy += (-(c.y - c.ty) * k - c.vy * z) * dt
    c.va += (-(c.a - c.ta) * k - c.va * z) * dt
    c.x += c.vx * dt
    c.y += c.vy * dt
    c.a += c.va * dt
    const far = Math.abs(c.x - c.tx) + Math.abs(c.y - c.ty)
    return moving || far > 0.3 || Math.abs(c.vx) + Math.abs(c.vy) > 3
  }

  /** 손에 밀린 카드는 미끄러지다 멈추고, 상의 끝에서는 부드럽게 되밀린다. */
  private slide(c: PileCard, dt: number): boolean {
    const R = this.region
    const slow = Math.pow(0.0032, dt)
    c.x += c.vx * dt
    c.y += c.vy * dt
    c.a += c.va * dt
    c.vx *= slow
    c.vy *= slow
    c.va *= slow
    if (R) {
      c.vx += (clamp(c.x, R.x0, R.x1) - c.x) * 112 * dt
      c.vy += (clamp(c.y, R.y0, R.y1) - c.y) * 112 * dt
    }
    return Math.abs(c.vx) + Math.abs(c.vy) > 2 || Math.abs(c.va) > 0.02
  }

  // ── 안쪽 일 ────────────────────────────────────────────────────────────────

  private refit(was: PileRegion, now: PileRegion): void {
    const map = (v: number, a0: number, a1: number, b0: number, b1: number) =>
      b0 + clamp((v - a0) / (a1 - a0 || 1), 0, 1) * (b1 - b0)
    set(this.width, now.w, this.still)
    for (const c of this.cards) {
      const [x, y, a] = c.homing ? [c.tx, c.ty, c.ta] : [c.x, c.y, c.a]
      this.send(
        c,
        map(x, was.x0, was.x1, now.x0, now.x1),
        map(y, was.y0, was.y1, now.y0, now.y1),
        a,
        0
      )
    }
    this.settleOrRun()
  }

  private get still(): boolean {
    return this.calm || !this.alive
  }

  private get open(): boolean {
    return this.shape === 'loose' || this.shape === 'fan' || this.shape === 'cut'
  }

  private wake(): void {
    this.onWake?.()
  }

  private off(range: number): number {
    return (this.random() - 0.5) * range
  }

  private raise(c: PileCard): void {
    this.order.splice(this.order.indexOf(c), 1)
    this.order.push(c)
  }

  private send(c: PileCard, x: number, y: number, a: number, wait: number): void {
    c.tx = x
    c.ty = y
    c.ta = a
    c.wait = this.still ? 0 : wait
    c.homing = true
    c.held = false
  }

  /** 움직임을 줄인 사람과, 아직 그리지 못하는 동안에는 바로 끝 모습으로. */
  private settleOrRun(): void {
    if (this.still) {
      for (const c of this.cards) {
        if (!c.homing) continue
        c.x = c.tx
        c.y = c.ty
        c.a = c.ta
        c.vx = c.vy = c.va = 0
        c.wait = 0
        c.zoom = 1
      }
    }
    this.wake()
  }

  private deckAt(x: number, y: number, w: number, deg: number, tall: boolean, away: boolean): void {
    this.shape = tall ? 'cut' : 'deck'
    this.hover = null
    this.hand = null
    set(this.width, w, away || this.still)
    if (away) set(this.seen, this.still ? 1 : 0, true)
    set(this.seen, 1, this.still)
    this.order.forEach((c, i) => {
      const n = i / DECK_PLACES
      this.send(
        c,
        x + (n - 0.5) * w * 0.05 + (c.u - 0.5) * 1.2,
        y - (n - 0.5) * w * (tall ? 0.3 : 0.13) + (c.v - 0.5) * 1.2,
        deg * DEG + (c.n - 0.5) * 0.018,
        away ? 0 : (DECK_PLACES - 1 - i) * 0.0025
      )
      if (!away) return
      c.x = c.tx
      c.y = c.ty
      c.a = c.ta
      c.vx = c.vy = c.va = 0
      c.zoom = 1
    })
    this.settleOrRun()
  }

  private placeStar(
    x: number,
    y: number,
    w: number,
    deg: number,
    turn: number,
    away: boolean
  ): void {
    const { star } = this
    const now = away || this.still
    // 덱에 합쳐졌던 카드는 덱에서 다시 나온다.
    if (!star.shown && !now) this.starOnDeck()
    star.shown = true
    set(star.x, x, now)
    set(star.y, y, now)
    set(star.w, w, now)
    set(star.a, deg * DEG, now)
    set(star.turn, turn, now)
    this.wake()
  }

  /** 갈 곳은 그대로 두고, 뒷면으로 덱 맨 위에 얹는다. */
  private starOnDeck(): void {
    const { x, y, w, a, turn } = this.star
    const top = this.order[this.order.length - 1]
    const from = [top.x, top.y, this.width.at, top.a, 0]
    for (const [i, s] of [x, y, w, a, turn].entries()) {
      s.at = from[i]
      s.speed = 0
    }
  }

  /** 섞는 화면의 자리. 덱이 없었으면(새로고침 등) 가운데에서 시작한다. */
  private table(): PileRegion | null {
    const R = this.region
    if (!R || !(R.x1 > R.x0) || !(R.y1 > R.y0)) return null
    this.star.shown = false
    if (this.shape === 'gone' || this.shape === 'leave') {
      this.deckAt(R.across / 2, (R.y0 + R.y1) / 2, R.w, 0, false, true)
    }
    this.hover = null
    return R
  }

  private inFan(x: number): number | null {
    // 겹친 카드에서 보이는 곳은 왼쪽 끝이라, 가운데가 아니라 그쪽을 기준으로 잰다.
    const edge = this.width.at * 0.3
    let best: PileCard | null = null
    for (const c of this.order) {
      if (c.out) continue
      if (!best || Math.abs(c.x - edge - x) < Math.abs(best.x - edge - x)) best = c
    }
    return best?.id ?? null
  }

  private hold(share: number): void {
    const free = this.order.filter((c) => !c.out)
    const top = free.slice(Math.round(free.length * (1 - share)))
    for (const c of top) c.held = true
  }

  /** 떼기: 잡은 높이에서부터 위쪽이 손을 따라온다. */
  private lift(hand: Hand, x: number, y: number): void {
    if (!hand.grip) {
      const R = this.region
      const middle = R ? (R.y0 - R.w * 0.9 + R.bottom) / 2 + 4 : hand.y0
      this.hold(clamp(0.5 + (hand.y0 - middle) / (this.width.to * 1.9), 0.2, 0.8))
      const held = this.cards.filter((c) => c.held)
      hand.grip = new Map(held.map((c) => [c, [c.tx, c.ty] as const]))
    }
    for (const [c, [bx, by]] of hand.grip) {
      c.tx = bx + x - hand.x0
      c.ty = by + y - hand.y0
      c.ta = (x - hand.x0) * 0.0009
      c.homing = true
    }
    this.settleOrRun()
  }

  /** 떼다 만 카드를 제자리로. */
  private letGo(hand: Hand): void {
    for (const [c, [x, y]] of hand.grip ?? []) {
      this.send(c, x, y, 0, 0)
    }
    this.settleOrRun()
  }

  private stir(x: number, y: number, dx: number, dy: number, seconds: number): void {
    const dt = Math.max(0.008, seconds)
    const reach = this.width.at * 1.35
    const vx = clamp(dx / dt, -2600, 2600)
    const vy = clamp(dy / dt, -2600, 2600)
    const far = Math.hypot(dx, dy)
    const near: PileCard[] = []
    this.hover = null
    for (const c of this.cards) {
      if (c.out) continue
      const rx = c.x - x
      const ry = c.y - y
      const d = Math.hypot(rx, ry)
      if (d > reach) continue
      if (d < reach * 0.8) near.push(c)
      if (c.homing) {
        c.homing = false
        c.wait = 0
        c.vx = c.vy = c.va = 0
      }
      const f = Math.pow(1 - d / reach, 1.3) * c.give
      const m = Math.min(1, dt * 26)
      c.vx += (vx * f - c.vx) * m * f * 1.5 + (rx / (d || 1)) * f * 34
      c.vy += (vy * f - c.vy) * m * f * 1.5 + (ry / (d || 1)) * f * 34
      c.va += ((rx * vy - ry * vx) / (reach * reach)) * f * 1.6 * m
    }
    this.stirred += far
    // 위아래 순서도 바뀌어야 정말 섞이는 것처럼 보인다.
    this.sinceSwap += far
    if (this.sinceSwap > BRUSH) {
      this.sinceSwap = 0
      this.onBrush?.()
      if (near.length > 0) this.raise(near[Math.floor(this.random() * near.length)])
    }
  }
}

/** 모양마다 끌려가는 세기와 멈추는 세기. */
const PULL: Record<PileShape, readonly [number, number]> = {
  gone: [120, 20],
  deck: [120, 20],
  cut: [120, 20],
  loose: [46, 12.5],
  fan: [60, 14],
  leave: [30, 9],
}
