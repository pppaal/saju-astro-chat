// src/components/tarot/table/develop.ts
//
// 뒤집은 카드에 그림이 떠오르는 움직임: 리더가 가리킬 곳에서부터 검은 선이 번져 나오고, 색 판이
// 살짝 어긋난 채 내려앉는다. 다 끝난 모습은 pictureOf 와 같다.

import { bakeDrawing } from '@/lib/tarot/inkDeck/ops'
import type { Point } from '@/lib/tarot/inkDeck/path'
import { drawPlates, toPath2D, type InkPlates } from '@/lib/tarot/inkDeck/press'
import { INK_CARD_HEIGHT, INK_CARD_WIDTH, type InkCard } from '@/lib/tarot/inkDeck/types'
import { buzz, play } from './feel'

export interface DevelopOptions {
  /** 검은 선이 다 나오기까지. */
  readonly ms: number
  /** 여기서부터 번진다(카드 좌표). 없으면 가운데. */
  readonly from: Point | null
  readonly onDone: () => void
}

export interface Developing {
  /** 기다리기 싫은 사람: 선을 바로 끝낸다. */
  hurry(): void
  stop(): void
}

/** 색 판이 내려앉는 시간. */
const LAND_MS = 360
/** 그 사이 종이에 닿는 때. */
const PRESS_MS = 190
/** 한 번에 스미지 않고 여러 겹으로 짙어진다. */
const SOAKS = 14

interface Job {
  readonly start: number
  readonly length: number
  /** 선 하나. */
  readonly line?: { readonly pts: readonly Point[]; readonly width: number }
  /** 한꺼번에 스미는 면. */
  readonly soak?: (ctx: CanvasRenderingContext2D) => void
  done: number
  soaks: number
}

const reach = ([x, y]: Point) =>
  Math.max(
    Math.hypot(x, y),
    Math.hypot(INK_CARD_WIDTH - x, y),
    Math.hypot(x, INK_CARD_HEIGHT - y),
    Math.hypot(INK_CARD_WIDTH - x, INK_CARD_HEIGHT - y)
  )

function jobsFor(card: InkCard, from: Point): Job[] {
  const far = reach(from)
  const distance = (pts: readonly Point[]) => {
    let least = Infinity
    for (let i = 0; i < pts.length; i += 3) {
      least = Math.min(least, Math.hypot(pts[i][0] - from[0], pts[i][1] - from[1]))
    }
    return least / far
  }
  const jobs: Job[] = []
  const add = (near: number, length: number, what: Pick<Job, 'line' | 'soak'>) =>
    jobs.push({ start: Math.min(near * 0.82, 1 - length), length, ...what, done: 0, soaks: SOAKS })
  for (const op of bakeDrawing(card)) {
    if (op.kind === 'line' || op.kind === 'white') {
      for (const { pts } of op.subs) {
        add(distance(pts), 0.1 + Math.min(0.3, pts.length / 520), {
          line: { pts, width: op.width + 6 },
        })
      }
    } else if (op.kind === 'solid') {
      const path = toPath2D(op.subs)
      add(Math.min(...op.subs.map((s) => distance(s.pts))) + 0.05, 0.14, {
        soak: (ctx) => ctx.fill(path),
      })
    } else if (op.kind === 'text') {
      add(1, 0.1, {
        soak: (ctx) => ctx.fillRect(op.x - 250, op.y - op.size, 500, op.size * 1.4),
      })
    }
  }
  return jobs
}

/** 판의 잉크를 물감처럼 쓰는 붓. 못 쓰는 브라우저면 null. */
function brush(ctx: CanvasRenderingContext2D, plate: HTMLCanvasElement, scale: number) {
  const pattern = ctx.createPattern(plate, 'no-repeat')
  if (!pattern || typeof pattern.setTransform !== 'function') return null
  pattern.setTransform(new DOMMatrix().scale(1 / scale))
  return pattern
}

function drawJobs(ctx: CanvasRenderingContext2D, jobs: readonly Job[], time: number): void {
  for (const job of jobs) {
    if (time < job.start) continue
    if (job.line) {
      if (job.done >= 1) continue
      const to = Math.min(1, (time - job.start) / job.length)
      const { pts, width } = job.line
      const last = pts.length - 1
      const [a, b] = [Math.floor(job.done * last), Math.ceil(to * last)]
      if (b > a) {
        ctx.lineWidth = width
        ctx.beginPath()
        ctx.moveTo(pts[a][0], pts[a][1])
        for (let i = a + 1; i <= b; i++) ctx.lineTo(pts[i][0], pts[i][1])
        ctx.stroke()
      }
      job.done = to
    } else if (job.soak && job.soaks > 0) {
      job.soaks -= 1
      ctx.globalAlpha = 0.24
      job.soak(ctx)
      ctx.globalAlpha = 1
    }
  }
}

/** t = 0..1. 비스듬히 들려 있다가 제자리에 붙는 색 판 위에 검은 판. */
function drawLanding(ctx: CanvasRenderingContext2D, plates: InkPlates, t: number): void {
  const { width: w, height: h } = plates.ink
  const u = 1 - Math.pow(1 - t, 3)
  drawPlates(ctx, plates, 0, 0, w, (tint, x, y) => {
    ctx.save()
    ctx.globalAlpha = Math.min(1, t * 1.7)
    ctx.translate(w / 2 - 0.05 * w * (1 - u), h / 2 - 0.0375 * h * (1 - u))
    ctx.rotate(-0.0122 * (1 - u))
    ctx.scale(1 + 0.035 * (1 - u), 1 + 0.035 * (1 - u))
    ctx.drawImage(tint, x - w / 2, y - h / 2, w, h)
    ctx.restore()
  })
}

/** ctx 의 캔버스는 판과 같은 크기여야 한다. 그림이 다 나오면 onDone 을 한 번 부른다. */
export function developInk(
  ctx: CanvasRenderingContext2D,
  card: InkCard,
  plates: InkPlates,
  { ms, from, onDone }: DevelopOptions
): Developing {
  const scale = plates.ink.width / INK_CARD_WIDTH
  const paint = brush(ctx, plates.ink, scale)
  let frame = 0
  let stopped = false
  const finish = () => {
    if (stopped) return
    stopped = true
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    drawPlates(ctx, plates, 0, 0, plates.ink.width)
    onDone()
  }
  if (!paint || typeof requestAnimationFrame !== 'function') {
    finish()
    return { hurry() {}, stop() {} }
  }

  const jobs = jobsFor(card, from ?? [INK_CARD_WIDTH / 2, INK_CARD_HEIGHT / 2])
  play('ink')
  let spent = 0
  let last = 0
  let landing = -1
  const step = (now: number) => {
    if (stopped) return
    const passed = last ? Math.min(50, now - last) : 16
    last = now
    if (landing < 0) {
      spent += passed
      const u = Math.min(1, spent / ms)
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.lineCap = ctx.lineJoin = 'round'
      ctx.strokeStyle = ctx.fillStyle = paint
      drawJobs(ctx, jobs, u * (1.25 - 0.25 * u))
      if (u >= 1) landing = 0
    } else {
      if (landing < PRESS_MS && landing + passed >= PRESS_MS) {
        play('press')
        buzz(12)
      }
      landing += passed
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      drawLanding(ctx, plates, Math.min(1, landing / LAND_MS))
      if (landing >= LAND_MS) return finish()
    }
    frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
  return {
    hurry: () => {
      spent = Math.max(spent, ms)
    },
    stop: () => {
      stopped = true
      cancelAnimationFrame(frame)
    },
  }
}
