'use client'

// 손가락으로 모서리를 들어 넘기는 카드. 카드(Stage 의 .card) 위에 겹쳐 놓이고, 들리기 시작하면 밑의
// 그림을 가리고 휘는 종이를 대신 그린다. 다 넘어가면 빈 앞면이고, 거기에 InkFace 가 그림을 떠올린다.
//
// 넘기는 단추는 화면(ReadScreen)에 따로 있다 — 손으로 못 넘기는 사람과 키보드를 쓰는 사람의 길이다.

import { useEffect, useRef, type PointerEvent } from 'react'
import styles from './BendCard.module.css'
import { easeFall, easeInOut, fallMs, letGo, liftOf, sideOf } from './bend'
import { benderFor, type Bender } from './bendPaint'
import { useInkCard } from './InkFace'
import { isPressed, pictureOf, pressAhead, sharpWidth } from './pressed'

/** 살짝 들어 보이고 나서 이만큼 들린 채로 기다린다. */
const RESTING = 0.06
/** 카드가 자리에 앉은 다음(.45초) 한 번 들어 보인다. */
const HINT_AFTER_MS = 850
const HINT: ReadonlyArray<readonly [to: number, ms: number]> = [
  [0.17, 520],
  [0.05, 620],
  [0.13, 700],
  [RESTING, 800],
]

export interface BendCardProps {
  /** 펼친 카드의 폭(px). */
  readonly width: number
  /** 상 전체의 폭(px). */
  readonly room: number
  /** true 가 되면 지금 들린 데서 끝까지 넘어간다. */
  readonly over: boolean
  /** 톡 눌러도 넘어가는가. 첫 카드는 크레딧이 쓰여서 살짝 들어 보이기만 한다. */
  readonly tapTurns: boolean
  /** 넘기기로 했다. */
  readonly onTurn: () => void
  /** 다 넘어가 빈 앞면이 반듯하게 놓였다. */
  readonly onFlat: () => void
}

interface Grip {
  readonly pointer: number
  readonly x: number
  readonly y: number
  /** 잡았을 때 이미 들려 있던 만큼. */
  from: number
  /** 어느 쪽 모서리인지 정해졌는가. */
  sided: boolean
  moved: number
  speed: number
  lastX: number
  lastTime: number
}

/** 화면 밖의 값 하나(들린 정도)를 움직이고 그리는 일. React 상태로 두면 장면마다 다시 그리게 된다. */
class Lifter {
  amount = 0
  side: 1 | -1 = 1
  private run = 0

  constructor(
    private readonly width: number,
    private readonly bender: Bender,
    private readonly ctx: CanvasRenderingContext2D,
    private readonly card: HTMLElement,
    private readonly ground: HTMLElement
  ) {}

  show(amount: number): void {
    this.amount = amount
    this.card.toggleAttribute('data-bending', amount > 0)
    // 카드가 크게 들린 동안에는 자리 이름과 안내가 옅어진다(ReadScreen.module.css).
    this.card.closest('[data-step]')?.toggleAttribute('data-lifting', amount > 0.22 && amount < 1)
    if (amount <= 0) return
    const { left, right, rise, slant, halfWidth } = this.bender.draw(this.ctx, amount, this.side)
    const up = Math.min(1, rise / (this.width * 0.6))
    const middle = (left + right) / 2
    const x = 2 + middle * this.side * Math.cos(slant) * 0.6 + up * 14
    const y = 6 + middle * Math.sin(slant) * 0.4 + up * 34
    const wide = Math.max(0.25, Math.min(1.1, (right - left) / (2 * halfWidth)))
    this.ground.style.transform = `translate(${x}px, ${y}px) scale(${wide}, ${1 - up * 0.06})`
    this.ground.style.opacity = String(1 - up * 0.65)
  }

  /** 끝까지 갔으면 true, 도중에 멈췄으면 false. */
  move(to: number, ms: number, ease = easeInOut): Promise<boolean> {
    this.stop()
    const run = ++this.run
    const from = this.amount
    let start = 0
    return new Promise((resolve) => {
      const step = (now: number) => {
        if (run !== this.run) return resolve(false)
        start ||= now
        const t = Math.min(1, (now - start) / ms)
        this.show(from + (to - from) * ease(t))
        if (t >= 1) return resolve(true)
        requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    })
  }

  stop(): void {
    this.run++
  }

  async hint(): Promise<void> {
    for (const [to, ms] of HINT) if (!(await this.move(to, ms))) return
  }

  end(): void {
    this.stop()
    this.show(0)
  }
}

export function BendCard(props: BendCardProps) {
  const { width, room, over } = props
  const back = useInkCard('back')
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const ground = useRef<HTMLDivElement>(null)
  const lifter = useRef<Lifter | null>(null)
  const grip = useRef<Grip | null>(null)
  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })

  // 종이를 준비하고, 잠시 뒤 모서리를 살짝 들어 보인다.
  useEffect(() => {
    const el = canvas.current
    const card = root.current?.parentElement
    const shade = ground.current
    const ctx = el?.getContext('2d')
    if (back === undefined || !el || !ctx || !card || !shade) return
    const px = sharpWidth(width)
    let live = true
    let timer = 0
    const lay = () => {
      const bender = live && benderFor(width, room, back && pictureOf(back, px))
      if (!bender) return
      el.width = Math.round(bender.width * bender.sharp)
      el.height = Math.round(bender.height * bender.sharp)
      el.style.width = `${(bender.width / width) * 100}%`
      const mine = new Lifter(width, bender, ctx, card, shade)
      lifter.current = mine
      timer = window.setTimeout(() => {
        if (!grip.current && !latest.current.over) void mine.hint()
      }, HINT_AFTER_MS)
    }
    if (!back || isPressed(back, px)) lay()
    else void pressAhead(back, px, () => live).then(lay)
    return () => {
      live = false
      window.clearTimeout(timer)
      lifter.current?.end()
      lifter.current = null
    }
  }, [back, width, room])

  useEffect(() => {
    if (!over) return
    grip.current = null
    const mine = lifter.current
    if (!mine) return latest.current.onFlat()
    const from = mine.amount
    void mine.move(1, fallMs(from), from > 0.3 ? easeFall : easeInOut).then((done) => {
      if (done) latest.current.onFlat()
    })
  }, [over])

  const down = (e: PointerEvent<HTMLDivElement>) => {
    const mine = lifter.current
    if (over || !mine || grip.current || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    mine.stop()
    grip.current = {
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      from: mine.amount,
      sided: false,
      moved: 0,
      speed: 0,
      lastX: e.clientX,
      lastTime: e.timeStamp,
    }
  }

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const mine = lifter.current
    const g = grip.current
    if (!mine || !g || g.pointer !== e.pointerId) return
    const [dx, dy] = [e.clientX - g.x, e.clientY - g.y]
    if (!g.sided && Math.abs(dx) > 5) {
      g.sided = true
      const side = sideOf(dx)
      // 반대쪽 모서리로 바꿔 잡으면 들려 있던 만큼은 없던 일이 된다.
      if (side !== mine.side) g.from = 0
      mine.side = side
    }
    const passed = e.timeStamp - g.lastTime
    if (passed > 0) g.speed = 0.6 * g.speed + (0.4 * Math.abs(e.clientX - g.lastX)) / passed
    g.moved = Math.max(g.moved, Math.hypot(dx, dy))
    g.lastX = e.clientX
    g.lastTime = e.timeStamp
    mine.show(liftOf(g.from, dx, dy, mine.side, width))
  }

  const up = (e: PointerEvent<HTMLDivElement>) => {
    const mine = lifter.current
    const g = grip.current
    if (!mine || !g || g.pointer !== e.pointerId) return
    grip.current = null
    const what =
      e.type === 'pointercancel'
        ? 'back'
        : letGo({ moved: g.moved, lifted: mine.amount, speed: g.speed })
    if (what === 'over' || (what === 'tap' && props.tapTurns)) return props.onTurn()
    if (what === 'tap') return void mine.hint()
    void mine.move(RESTING, 260)
  }

  return (
    <div ref={root} className={styles.bend} aria-hidden="true">
      <div ref={ground} className={styles.ground} />
      <canvas ref={canvas} className={styles.paper} />
      <div
        className={styles.grip}
        data-grip=""
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
    </div>
  )
}
