// src/lib/social/toon/stage/layout.ts
//
// Where people stand and where bubbles go. The rules (a bubble never lies on a face or on another bubble,
// reading runs from the top left to the bottom right, tails reach the mouth) are conditions, everything else
// is a price: big heads and big letters are cheap, long tails, hidden hands and cut props are expensive.
// We try many arrangements and take the cheapest. Same script, same picture.
import type { Box, ToonLine } from '../types'
import {
  armsOf,
  asideBoxes,
  faceOval,
  headBox,
  headOval,
  keepBoxes,
  wordBox,
  spot,
  tips,
  type Figure,
} from './actors'
import { PAD, tailFrom, tailPoints, type Bubble, type BubbleKind, type Tail } from './bubbles'
import {
  bottom,
  boxInOval,
  clamp,
  common,
  grow,
  inside,
  middle,
  pointInOval,
  right,
  touches,
  type Oval,
} from './geometry'
import { block, breaks, cleanText, type Block, type FontName } from './text'

/** One arrangement of the people (and of a large thing like a card), with its own price. */
export interface Setup {
  figures: Figure[]
  /** things no bubble may lie on */
  blocked: Box[]
  /** price of the arrangement itself: the smaller the heads, the higher */
  price: number
}

export interface Solved {
  setup: Setup
  bubbles: Bubble[]
  sfx?: { block: Block; x: number; y: number; turn: number }
  price: number
  problems: string[]
}

/** Letter sizes of speech in field units (x 1.35 = printed pixels). Never below the last one. */
export const SIZES = [54, 48, 43, 38, 34] as const
const GAP = 14
const STEP = 26

interface Candidate {
  box: Box
  block: Block
  tail?: Tail
  price: number
}

interface Wish {
  line: ToonLine
  kind: BubbleKind
  font: FontName
  text: string
  /** index into figures, -1 = nobody in the picture */
  who: number
}

const kindOf = (l: ToonLine): BubbleKind => (l.who === 'box' ? 'box' : (l.voice ?? 'say'))

function wishes(
  lines: readonly ToonLine[],
  figures: readonly Figure[],
  problems: string[]
): Wish[] {
  return lines
    .map((line) => {
      const kind = kindOf(line)
      const font: FontName = kind === 'shout' ? 'shout' : 'talk'
      const { text, lost } = cleanText(font, line.text)
      if (lost.length) problems.push(`no letter for ${[...new Set(lost)].join(' ')}`)
      return { line, kind, font, text, who: figures.findIndex((f) => f.actor.who === line.who) }
    })
    .filter((w) => w.text !== '')
}

const sizeFor = (w: Wish, size: number): number =>
  w.kind === 'shout'
    ? size * 1.3
    : w.kind === 'box'
      ? size * 0.88
      : w.kind === 'whisper'
        ? size * 0.92
        : size

interface Scene {
  heads: Oval[]
  faces: Oval[]
  keeps: Box[]
  tips: ReturnType<typeof tips>[]
  mouths: Array<[number, number]>
  /** everybody from the neck down */
  bodies: Box[]
  setup: Setup
}

const sceneOf = (setup: Setup): Scene => ({
  heads: setup.figures.map((f) => headOval(f)),
  faces: setup.figures.map(faceOval),
  // the dog on somebody's shoulder must not look like the one who speaks
  keeps: setup.figures.flatMap((f) => [...keepBoxes(f), ...asideBoxes(f)]),
  tips: setup.figures.map(tips),
  mouths: setup.figures.map((f) => spot(f, ...f.art.mouth)),
  bodies: setup.figures.map((f) => {
    const w = (f.art.shoulder[0] + 20) * f.s
    return f.art.hangs
      ? { x: f.x - w, y: f.y - 1000, w: 2 * w, h: 1000 }
      : { x: f.x - w, y: f.y + 16 * f.s, w: 2 * w, h: 1000 }
  }),
  setup,
})

const free = (b: Box, area: Box, s: Scene): boolean =>
  inside(b, area) &&
  !s.heads.some((o) => boxInOval(b, o, 5)) &&
  !s.faces.some((o) => boxInOval(b, o, 5)) &&
  !s.setup.blocked.some((k) => touches(b, k, 6))

function hiddenPrice(b: Box, s: Scene): number {
  let p = 0
  for (const k of s.keeps) {
    const c = common(b, k)
    if (c > 0) p += 12 + (110 * c) / (k.w * k.h)
  }
  return p
}

/** A bubble on somebody else's chest looks like the words of that person. */
function strangerPrice(b: Box, who: number, s: Scene): number {
  let p = 0
  s.bodies.forEach((body, j) => {
    if (j !== who) p += (common(b, body) / (b.w * b.h)) * (who < 0 ? 30 : 46)
  })
  return p
}

/** The cheapest tail from this box to the speaker, or null when none is possible for less than `most`. */
function bestTail(
  b: Box,
  who: number,
  s: Scene,
  most = Infinity
): { tail: Tail; price: number } | null {
  let best: { tail: Tail; price: number } | null = null
  for (const tip of s.tips[who]) {
    if (
      pointInOval(
        tip.at[0],
        tip.at[1],
        { x: b.x + b.w / 2, y: b.y + b.h / 2, rx: b.w / 2, ry: b.h / 2 },
        1.1
      )
    )
      continue
    const tail = tailFrom(
      b,
      tip.at,
      tip.kind === 'side' ? Math.sign(tip.at[0] - s.faces[who].x) * 14 : 0
    )
    const len = Math.hypot(tail.to[0] - tail.from[0], tail.to[1] - tail.from[1])
    const straight = Math.max(
      b.x - tail.to[0],
      tail.to[0] - right(b),
      b.y - tail.to[1],
      tail.to[1] - bottom(b)
    )
    if (straight < 26 || len > 430) continue
    let price =
      Math.max(0, 46 - len) * 0.8 +
      Math.max(0, len - 80) * 0.26 +
      (tip.kind === 'side' ? 0 : tip.kind === 'chin' ? 9 : 16) +
      // sideways over somebody's head the tail points at nobody
      (tip.kind === 'top' && (tail.side === 'left' || tail.side === 'right') ? 14 : 0)
    // a tail that runs almost flat along the edge of its bubble looks broken
    const lean =
      tail.side === 'top' || tail.side === 'bottom'
        ? Math.abs(tail.to[0] - tail.from[0]) / (Math.abs(tail.to[1] - tail.from[1]) + 1)
        : Math.abs(tail.to[1] - tail.from[1]) / (Math.abs(tail.to[0] - tail.from[0]) + 1)
    if (lean > 2.6) continue
    price += Math.max(0, lean - 0.9) * 16
    // from right below the mouth the tail goes straight up, not around the cheek
    const [mouthX, mouthY] = s.mouths[who]
    if (tip.kind === 'side' && tail.side === 'top' && b.y > mouthY)
      if (b.x + 30 < mouthX && right(b) - 30 > mouthX) price += 26
    // what the tail runs over only adds to the price
    if (price >= (best?.price ?? most)) continue
    const points = tailPoints(tail)
    let ok = true
    points.forEach(([x, y], i) => {
      if (!ok) return
      if (i < points.length - 1) {
        if (pointInOval(x, y, s.faces[who], 0.96)) ok = false
        else if (tip.kind !== 'chin' && pointInOval(x, y, s.heads[who], 0.92)) price += 3.2
      }
      if (s.heads.some((o, j) => j !== who && pointInOval(x, y, o, 1.02))) ok = false
      if (s.setup.blocked.some((k) => x > k.x && x < right(k) && y > k.y && y < bottom(k)))
        ok = false
      for (const k of s.keeps) if (x > k.x && x < right(k) && y > k.y && y < bottom(k)) price += 5
    })
    if (ok && (!best || price < best.price)) best = { tail, price }
  }
  return best
}

/** A voice from outside points to the nearest side of the picture. */
function outerTail(b: Box, area: Box): { tail: Tail; price: number } {
  const [cx, cy] = middle(b)
  const toRight = cx > area.x + area.w / 2
  const x = toRight ? right(area) + 6 : area.x - 6
  const tail = tailFrom(b, [x, cy + b.h * 0.2])
  return { tail, price: Math.abs(x - (toRight ? right(b) : b.x)) * 0.5 }
}

function candidates(
  w: Wish,
  i: number,
  many: number,
  size: number,
  area: Box,
  s: Scene,
  limit: number
): Candidate[] {
  const all: Candidate[] = []
  const pad = PAD[w.kind]
  for (const lines of breaks(w.font, w.text, 5)) {
    const b = block(w.font, lines, Math.round(sizeFor(w, size)))
    const bw = Math.max(b.w + 2 * pad.x, w.kind === 'box' ? 0 : 96)
    const bh = b.h + 2 * pad.y
    if (bw > area.w || bh > area.h) continue
    // very flat or very tall bubbles are ugly
    const ratio = bw / bh
    const form = Math.max(0, ratio - 3.4) * 5 + Math.max(0, 1.05 - ratio) * 46
    for (let y = area.y; y <= bottom(area) - bh + 0.01; y += STEP)
      for (let x = area.x; x <= right(area) - bw + STEP - 0.01; x += STEP) {
        const box = { x: Math.min(x, right(area) - bw), y, w: bw, h: bh }
        let price = form + (y - area.y) * (i === 0 ? 0.075 : 0.012)
        if (many > 1 && i === 0) price += (x - area.x) * 0.025
        if (price >= limit || !free(box, area, s)) continue
        price += hiddenPrice(box, s)
        if (price >= limit) continue
        let tail: Tail | undefined
        if (w.kind === 'box') {
          price += Math.min(box.x - area.x, right(area) - right(box)) * 0.2
          price += Math.min(y - area.y, bottom(area) - bottom(box)) * 0.12
        } else if (w.who >= 0) {
          price += strangerPrice(box, w.who, s)
          // nearer to somebody else than to the speaker: who is talking?
          const [cx, cy] = middle(box)
          const far = (o: Oval): number => Math.hypot(cx - o.x, cy - o.y)
          const own = far(s.faces[w.who])
          if (s.faces.some((o, j) => j !== w.who && far(o) < own * 0.95)) price += 16
          if (price >= limit) continue
          const t = bestTail(box, w.who, s, limit - price)
          if (!t) continue
          tail = t.tail
          price += t.price
        } else {
          const t = outerTail(box, area)
          tail = t.tail
          // the tail needs a little way to the edge, else nobody sees that the voice comes from outside
          const way = Math.min(box.x - area.x, right(area) - right(box))
          price += t.price + Math.max(0, 52 - way) * 0.6 + strangerPrice(box, -1, s)
        }
        all.push({ box, block: b, tail, price })
      }
  }
  all.sort((a, b) => a.price - b.price)
  // keep the cheapest ones that differ from each other
  const most = many === 1 ? 1 : many === 2 ? 70 : 44
  const out: Candidate[] = []
  for (const c of all) {
    if (out.length >= most) break
    if (
      many > 1 &&
      out.some(
        (o) =>
          o.block.lines.length === c.block.lines.length &&
          Math.abs(o.box.x - c.box.x) < 40 &&
          Math.abs(o.box.y - c.box.y) < 40
      )
    )
      continue
    out.push(c)
  }
  return out
}

/** b is read after a. */
export function readsAfter(a: Box, b: Box): boolean {
  // further left and hardly lower: the eye would take it first
  if (right(b) < a.x + a.w * 0.4 && b.y < bottom(a) + 30) return false
  if (b.y >= bottom(a) - 4) return true
  return b.x >= right(a) - 4 && b.y >= a.y - 24 && middle(b)[1] > a.y + a.h * 0.25
}

const tailHits = (t: Tail | undefined, b: Box): boolean =>
  !!t &&
  tailPoints(t).some(
    ([x, y]) => x > b.x - 8 && x < right(b) + 8 && y > b.y - 8 && y < bottom(b) + 8
  )

interface Placed extends Candidate {
  joined?: number
}

function together(done: readonly Placed[], c: Placed): boolean {
  return done.every((d, i) => {
    const gap = c.joined === i ? 8 : GAP
    return (
      !touches(d.box, c.box, gap) &&
      (i !== done.length - 1 || readsAfter(d.box, c.box)) &&
      (i === done.length - 1 || c.box.y >= d.box.y - 24) &&
      !tailHits(d.tail, c.box) &&
      !tailHits(c.tail, d.box)
    )
  })
}

/** Second bubble of the same speaker: hangs under the first one with a short bridge. */
function hung(prev: Placed, index: number, w: Wish, size: number, area: Box, s: Scene): Placed[] {
  const out: Placed[] = []
  const pad = PAD[w.kind]
  for (const lines of breaks(w.font, w.text, 4)) {
    const b = block(w.font, lines, Math.round(sizeFor(w, size)))
    const bw = Math.max(b.w + 2 * pad.x, 96)
    const bh = b.h + 2 * pad.y
    const ratio = bw / bh
    const form = Math.max(0, ratio - 3.4) * 5 + Math.max(0, 1.05 - ratio) * 46
    const y = bottom(prev.box) + 26
    const spots = [prev.box.x, right(prev.box) - bw, prev.box.x + 46, right(prev.box) - bw - 46]
    spots.push(prev.box.x + (prev.box.w - bw) / 2, right(prev.box) - 130, prev.box.x + 130 - bw)
    for (const x of spots) {
      const box = { x: clamp(x, area.x, right(area) - bw), y, w: bw, h: bh }
      const shared = Math.min(right(box), right(prev.box)) - Math.max(box.x, prev.box.x)
      if (shared < 108 || !free(box, area, s)) continue
      if (tailHits(prev.tail, box)) continue
      out.push({ box, block: b, price: form + hiddenPrice(box, s) + 3, joined: index })
    }
  }
  return out
}

function arrange(
  list: readonly Wish[],
  size: number,
  area: Box,
  s: Scene,
  limit: number
): { placed: Placed[]; price: number } | null {
  if (!list.length) return { placed: [], price: 0 }
  const pools: Candidate[][] = []
  let sum = 0
  for (const [i, w] of list.entries()) {
    const pool = candidates(w, i, list.length, size, area, s, limit - sum)
    pools.push(pool)
    // hopeless already: do not look at the other lines
    if (!pool.length && !(i > 0 && w.who >= 0 && w.who === list[i - 1].who)) return null
    if (!(i > 0 && w.who === list[i - 1].who)) sum += pool[0]?.price ?? 0
  }
  const least = pools.map((p) => p[0]?.price ?? Infinity)
  // a bubble without a free place of its own may still hang on the one before it
  const hangsOn = list.map(
    (w, i) =>
      i > 0 &&
      w.who >= 0 &&
      w.who === list[i - 1].who &&
      w.kind !== 'box' &&
      list[i - 1].kind !== 'think' &&
      w.kind !== 'think'
  )
  if (least.some((p, i) => p === Infinity && !hangsOn[i])) return null
  const rest = list.map((_, i) =>
    list.slice(i + 1).reduce((sum, _w, j) => sum + (hangsOn[i + 1 + j] ? 0 : least[i + 1 + j]), 0)
  )
  let best: { placed: Placed[]; price: number } | null = null
  let ceiling = limit
  const walk = (i: number, done: Placed[], price: number): void => {
    if (i === list.length) {
      if (price < ceiling) {
        ceiling = price
        best = { placed: done, price }
      }
      return
    }
    const try1 = (c: Placed): void => {
      const p = price + c.price
      if (p + rest[i] >= ceiling || !together(done, c)) return
      walk(i + 1, [...done, c], p)
    }
    if (hangsOn[i])
      hung(done[i - 1], i - 1, list[i], size, area, s)
        .sort((a, b) => a.price - b.price)
        .forEach(try1)
    for (const c of pools[i]) {
      if (price + c.price + rest[i] >= ceiling) break
      try1(c)
    }
  }
  walk(0, [], 0)
  return best
}

/** A sound word: the largest free place, slightly turned. */
function placeSfx(
  text: string,
  area: Box,
  s: Scene,
  placed: readonly Placed[]
): { sfx: NonNullable<Solved['sfx']>; price: number } | null {
  const word = text.toUpperCase()
  for (let size = 210; size >= 74; size -= 14) {
    const b = block('shout', [word], size)
    const box = { w: b.w + size * 0.22, h: b.h + size * 0.34 }
    if (box.w > area.w) continue
    let best: { x: number; y: number; price: number } | null = null
    for (let y = area.y - 6; y <= bottom(area) - box.h + 6; y += 24)
      for (let x = area.x - 6; x <= right(area) - box.w + 6; x += 24) {
        const at = { x, y, ...box }
        if (s.heads.some((o) => boxInOval(at, o, 2)) || s.faces.some((o) => boxInOval(at, o)))
          continue
        if (s.setup.blocked.some((k) => touches(at, k, 2))) continue
        if (placed.some((p) => touches(at, p.box, 8) || tailHits(p.tail, at))) continue
        const price = hiddenPrice(at, s) * 1.3 + Math.abs(y + box.h / 2 - 560) * 0.02
        if (!best || price < best.price) best = { x, y, price }
      }
    if (best && best.price < 45)
      return {
        sfx: {
          block: b,
          x: best.x + box.w / 2,
          y: best.y + box.h / 2,
          turn: best.x + box.w / 2 < 400 ? -7 : 6,
        },
        price: best.price + (210 - size) * 0.28,
      }
  }
  return null
}

const FONT_PRICE = 2.9

/** A few words alone in a picture are the punch line: they may be much larger. */
const PUNCH = { sizes: [78, 70, 62, ...SIZES], letters: 22, price: 0.9 } as const

/** What small letters cost, and which sizes are tried. */
function sizesFor(list: readonly Wish[], sfx: boolean): Array<{ size: number; price: number }> {
  if (list.length === 1 && !sfx && list[0].text.length <= PUNCH.letters)
    return PUNCH.sizes.map((size) => ({
      size,
      price:
        (PUNCH.sizes[0] - Math.max(size, SIZES[0])) * PUNCH.price +
        Math.max(0, SIZES[0] - size) * FONT_PRICE,
    }))
  return SIZES.map((size) => ({ size, price: list.length ? (SIZES[0] - size) * FONT_PRICE : 0 }))
}

export interface Task {
  lines: readonly ToonLine[]
  sfx?: string
  area: Box
  setups: Setup[]
}

/** The cheapest arrangement. Never throws: when nothing fits, the best try is returned with its problems. */
export function solve(task: Task): Solved {
  const problems: string[] = []
  const sorted = [...task.setups].sort((a, b) => a.price - b.price)
  const first = sorted[0]
  const list = wishes(task.lines, first.figures, problems)
  // every pair of arrangement and letter size, the most promising first
  const sizes = sizesFor(list, Boolean(task.sfx))
  const tries = sorted
    .flatMap((setup) => {
      const scene = sceneOf(setup)
      return sizes.map(({ size, price }) => ({ scene, size, floor: setup.price + price }))
    })
    .sort((a, b) => a.floor - b.floor)
  let best: Solved | null = null
  let spent = 0
  for (const t of tries) {
    if (best && t.floor >= best.price) break
    // enough good ones looked at
    if (best && ++spent > 120) break
    const got = arrange(list, t.size, task.area, t.scene, (best?.price ?? Infinity) - t.floor)
    if (!got) continue
    let price = t.floor + got.price
    let sfx: Solved['sfx']
    if (task.sfx) {
      const word = cleanText('shout', task.sfx).text
      const s = word ? placeSfx(word, task.area, t.scene, got.placed) : null
      price += s ? s.price : 120
      sfx = s?.sfx
    }
    if (best && price >= best.price) continue
    best = {
      setup: t.scene.setup,
      bubbles: got.placed.map((p, i) => ({
        kind: list[i].kind,
        block: p.block,
        box: p.box,
        tail: p.tail && p.joined === undefined ? p.tail : undefined,
        joined: p.joined,
      })),
      sfx,
      price,
      problems,
    }
    if (!list.length && !task.sfx) break
  }
  if (best) {
    if (task.sfx && !best.sfx) problems.push(`no room for the sound word "${task.sfx}"`)
    return best
  }
  return squeeze(task, list, sorted[sorted.length - 1], problems)
}

/** Last way out: smallest people, smallest letters, bubbles stacked where they do least harm. */
function squeeze(task: Task, list: readonly Wish[], setup: Setup, problems: string[]): Solved {
  const s = sceneOf(setup)
  const bubbles: Bubble[] = []
  let y = task.area.y
  for (const w of list) {
    const size = Math.round(sizeFor(w, SIZES[SIZES.length - 1]))
    const pad = PAD[w.kind]
    const options = breaks(w.font, w.text, 5)
      .map((l) => block(w.font, l, size))
      .filter((b) => b.w + 2 * pad.x <= task.area.w)
    const b = options[0] ?? block(w.font, [w.text], size)
    if (!options.length) problems.push(`text does not fit: "${w.text}"`)
    const box = { x: task.area.x, y, w: b.w + 2 * pad.x, h: b.h + 2 * pad.y }
    if (s.heads.some((o) => boxInOval(box, o)) || s.setup.blocked.some((k) => touches(box, k)))
      problems.push(`bubble over a face: "${w.text}"`)
    if (bottom(box) > bottom(task.area)) problems.push(`text does not fit: "${w.text}"`)
    y = bottom(box) + GAP
    const t = w.kind !== 'box' && w.who >= 0 ? bestTail(box, w.who, s) : null
    bubbles.push({ kind: w.kind, block: b, box, tail: t?.tail })
  }
  return {
    setup,
    bubbles,
    price: Infinity,
    problems: problems.length ? problems : ['no good arrangement'],
  }
}

/** What an arrangement of people costs before any bubble is placed. */
export function peoplePrice(
  figures: readonly Figure[],
  area: Box,
  want: number,
  /** on a cover the faces count, hands and horns may leave the picture */
  poster = false
): number {
  let price = 0
  figures.forEach((f, i) => {
    const h = headBox(f)
    price += Math.max(0, want - f.s) * (poster ? 150 : [105, 82, 120][figures.length - 1])
    // ears and horns may leave the picture a little, never the face
    price +=
      (Math.max(0, area.x - h.x) + Math.max(0, right(h) - right(area))) * (poster ? 0.15 : 0.36) +
      Math.max(0, area.y - h.y) * (poster ? 0.5 : 0.32)
    const face = faceOval(f)
    if (
      face.x - face.rx < area.x + 8 ||
      face.x + face.rx > right(area) - 8 ||
      face.y - face.ry < area.y ||
      face.y + face.ry > bottom(area)
    )
      price += 400
    const a = armsOf(f.actor, f.art, f.toward)
    const cutLow = f.art.hangs ? 0 : f.y + a.low * f.s - (bottom(area) + 8)
    price += Math.max(0, cutLow) * (poster ? 0.05 : a.keep.length ? 0.42 : 0.12)
    const [l, r] = f.art.hangs ? [a.reach[1], a.reach[0]] : a.reach
    price +=
      (Math.max(0, area.x - (f.x - l * f.s)) + Math.max(0, f.x + r * f.s - right(area))) *
      (poster ? 0.1 : figures.length > 2 ? 0.16 : 0.3)
    // half a flag at the edge is only a black bar: who stands alone has the room to show it or lose it
    if (figures.length === 1)
      for (const b of asideBoxes(f)) {
        const seen = Math.max(0, Math.min(right(b), right(area)) - Math.max(b.x, area.x)) / b.w
        price += 4 * seen * (1 - seen) * (poster ? 45 : 20)
      }
    // words on a cake or a list that nobody can read are no words
    const words = wordBox(f)
    if (words) price += (1 - common(words, area) / (words.w * words.h)) * 420
    const mine = headOval(f)
    figures.forEach((g, j) => {
      if (j <= i) return
      const other = headBox(g)
      const over = common(h, other)
      if (over) {
        const face2 = faceOval(g)
        const near = Math.hypot(
          (mine.x - face2.x) / (face.rx + face2.rx),
          (face.y - face2.y) / (face.ry + face2.ry)
        )
        price += (over / (Math.min(h.w * h.h, other.w * other.h) || 1)) * (poster ? 90 : 160)
        if (near < 1.06) price += 300
        // a horn or a hat in front of somebody's eyes (who stands lower stands in front)
        const [eyes, front] = f.y > g.y ? [face2, h] : [face, other]
        const b = { x: eyes.x - eyes.rx, y: eyes.y - eyes.ry, w: 2 * eyes.rx, h: 2 * eyes.ry }
        price += (common(b, front) / (b.w * b.h)) * (poster ? 170 : 60)
      }
    })
    // hands in front of somebody else's face
    figures.forEach((g, j) => {
      if (j === i) return
      // a sword or a lantern that seems to stick in somebody else's head
      const h2 = headBox(g)
      for (const b of asideBoxes(f)) price += (common(b, h2) / (b.w * b.h)) * (poster ? 150 : 260)
      const hair = headOval(g, 0.9)
      const eyes = faceOval(g)
      for (const k of keepBoxes(f)) {
        const hand = grow(k, -8)
        if (words && j > i) price += (common(words, headBox(g)) / (words.w * words.h)) * 200
        price += boxInOval(hand, eyes) ? 260 : boxInOval(hand, hair) ? 60 : 0
      }
    })
  })
  // an empty wall between the hook and the heads makes everybody small
  if (poster)
    price += Math.max(0, Math.min(...figures.map((f) => headBox(f).y)) - area.y - 24) * 0.16
  return price
}
