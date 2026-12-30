// src/lib/social/toon/stage/scenes.ts
//
// The six kinds of panels. A scene returns two layers: what is inked and the letters above it.
import {
  INK,
  PAPER,
  RED,
  SAND,
  WHITE,
  at,
  chain,
  fill,
  line,
  oval,
  roundRect,
  shape,
  union,
  withWeight,
} from '../art/kit'
import { hand } from '../art/arms'
import { GROUND, TONE, drawPlace, isDarkGround } from '../art/places'
import type {
  Box,
  ToonActor,
  ToonCardPanel,
  ToonChatPanel,
  ToonFace,
  ToonGround,
  ToonLine,
  ToonPanel,
  ToonPlace,
  ToonSplitPanel,
  ToonStagePanel,
  ToonClosePanel,
  ToonTitlePanel,
  ToonWho,
} from '../types'
import {
  asideBoxes,
  drawBody,
  drawFront,
  drawHead,
  faceOval,
  figure,
  headBox,
  keepBoxes,
  lookOf,
  spot,
  writingProblem,
  type Figure,
} from './actors'
import { drawBubbles, PAD } from './bubbles'
import { cardAt, cardBox } from './cards'
import { bottom, common, grow, middle, right } from './geometry'
import { peoplePrice, solve, type Setup, type Solved } from './layout'
import { nameOf, namePlate, type NamePlate } from './names'
import { peopleSetups, type PeopleOptions } from './people'
import { poster } from './poster'
import { block, breaks, cleanText, letters, textWidth, type Block } from './text'

export interface Layers {
  ink: string
  letters: string
  problems: string[]
  who: ToonWho[]
  /** inked over the frame: the strips of tape with names */
  over?: string
}

export interface PanelInput {
  /** the whole panel inside its frame */
  full: Box
  /** the part that is still free (a hook may stand above) */
  area: Box
  roll: () => number
  /** the face somebody makes in this story, for the small heads of a chat */
  mood: (who: ToonWho, text: string) => ToonFace
  /** who is seen for the first time here and gets a name */
  names?: ReadonlySet<ToonWho>
}

const MARGIN = 13
export const safe = (b: Box): Box => grow(b, -MARGIN)

const paint = (b: Box, color: string): string => fill(roundRect(b.x, b.y, b.w, b.h, 0), color)

/** The names under those who are new. */
const platesOf = (figures: readonly Figure[], input: PanelInput): NamePlate[] =>
  figures
    .filter((f) => input.names?.has(f.actor.who))
    .map((f) => namePlate(f, input.full, input.full.w / figures.length - 18, figures.length > 2))
    .filter((p) => p !== null)

/** No bubble lies on a name. */
const named = <T extends Setup>(setups: T[], input: PanelInput): T[] =>
  input.names?.size
    ? setups.map((s) => ({
        ...s,
        blocked: [...s.blocked, ...platesOf(s.figures, input).map((p) => p.box)],
      }))
    : setups

/** Everything of a solved arrangement, from the ground to the letters. */
function compose(
  solved: Solved,
  input: PanelInput,
  ground: ToonGround,
  place: ToonPlace,
  extra: {
    /** behind the people */
    behind?: string
    /** between bodies and hands */
    between?: (figures: Figure[]) => string
    target?: readonly [number, number]
    letters?: string
    lines: readonly ToonLine[]
    /** a face alone in the picture leans a little */
    lean?: boolean
  }
): Layers {
  const { figures } = solved.setup
  const plates = platesOf(figures, input)
  if (extra.lean && figures.length === 1 && !figures[0].art.hangs)
    figures[0].lean = [-3.2, 2.4, -1.4, 3.4][Math.floor(input.roll() * 4)]
  const dark = isDarkGround(ground)
  const speaker = figures.findIndex((f) => f.actor.who === extra.lines[0]?.who)
  const main = figures[Math.max(0, speaker)]
  const focus: [number, number] = main ? [faceOval(main).x, faceOval(main).y] : middle(input.area)
  const above = { ...input.full, h: input.area.y - input.full.y }
  const scenery = drawPlace(place, {
    ground,
    focus,
    roll: input.roll,
    covered: [...solved.bubbles.map((b) => b.box), ...(above.h > 20 ? [above] : [])],
  })
  const looks = figures.map((f, i) => {
    if (extra.target) return lookOf(f, extra.target)
    if (figures.length < 2) return lookOf(f)
    const other =
      speaker >= 0 && speaker !== i
        ? figures[speaker]
        : figures[i === 0 ? 1 : figures.length === 3 && i === 2 ? 1 : 0]
    const o = faceOval(other)
    return lookOf(f, [o.x, o.y])
  })
  // people further up stand further back
  const order = figures.map((_, i) => i).sort((a, b) => figures[a].y - figures[b].y)
  const { shapes, text } = drawBubbles(solved.bubbles, dark)
  let sfx = ''
  if (solved.sfx) {
    const { block: b, x, y, turn } = solved.sfx
    const [f, e] = ground === 'red' ? [PAPER, INK] : [RED, PAPER]
    sfx = `<g transform="rotate(${turn} ${x} ${y})">${letters(b, x, y - b.h / 2, {
      fill: f,
      edge: { color: e, width: 6 },
      outer: e === PAPER ? { color: INK, width: 11 } : undefined,
    })}</g>`
  }
  return {
    ink:
      paint(input.full, GROUND[ground]) +
      scenery.back +
      (extra.behind ?? '') +
      order.map((i) => drawBody(figures[i])).join('') +
      scenery.front +
      order.map((i) => drawHead(figures[i], looks[i])).join('') +
      (extra.between?.(figures) ?? '') +
      order.map((i) => drawFront(figures[i])).join('') +
      shapes,
    letters: sfx + (extra.letters ?? '') + text + plates.map((p) => p.letters).join(''),
    problems: [
      ...solved.problems,
      ...figures.map((f) => writingProblem(f.actor)).filter((p) => p !== null),
    ],
    who: figures.map((f) => f.actor.who),
    over: plates.map((p) => p.ink).join(''),
  }
}

/** Red people on a red ground, dark people on black: the panel gets a ground they stand out from. */
const RED_PEOPLE: ReadonlySet<ToonWho> = new Set(['mars', 'tiger', 'devil'])
export const groundFor = (ground: ToonGround, actors: readonly ToonActor[]): ToonGround =>
  ground === 'red' && actors.some((a) => RED_PEOPLE.has(a.who)) ? 'sand' : ground

/** Two actors of the same kind would share their words, so the second one is left out. */
const people = (actors: readonly ToonActor[]): ToonActor[] =>
  actors.filter((a, i) => actors.findIndex((b) => b.who === a.who) === i).slice(0, 3)

export function people2layers(
  panel: {
    ground: ToonGround
    place?: ToonPlace
    actors: ToonActor[]
    lines: ToonLine[]
    sfx?: string
  },
  input: PanelInput,
  options: PeopleOptions = {}
): Layers {
  const area = safe(input.area)
  const actors = people(panel.actors)
  const ground = groundFor(panel.ground, actors)
  const solved = solve({
    lines: panel.lines,
    sfx: panel.sfx,
    area,
    setups: named(peopleSetups(actors, area, { ceiling: input.full.y, ...options }), input),
  })
  return compose(solved, input, ground, panel.place ?? 'plain', {
    lines: panel.lines,
    lean: Boolean(options.close || options.poster),
  })
}

const stageScene = (p: ToonStagePanel, input: PanelInput): Layers =>
  p.photo ? photoScene(p, p.photo, input) : people2layers(p, input)

/** A photo somebody took: a white border, a dark picture, the time written under it. */
function photoScene(p: ToonStagePanel, stamp: string, input: PanelInput): Layers {
  const { full } = input
  const paper: Box = { x: full.x + 40, y: full.y + 44, w: full.w - 80, h: full.h - 92 }
  const picture: Box = { x: paper.x + 28, y: paper.y + 28, w: paper.w - 56, h: paper.h - 166 }
  const layers = people2layers(
    { ground: 'night', place: p.place, actors: p.actors, lines: [] },
    { ...input, full: picture, area: picture, names: undefined }
  )
  const { text, lost } = cleanText('shout', stamp.toUpperCase())
  const words = block('shout', [text], 104)
  const problems = [...layers.problems]
  if (lost.length) problems.push(`no letter for ${lost.join(' ')}`)
  if (words.w > picture.w) problems.push(`text does not fit: "${stamp}"`)
  if (p.lines.length) problems.push('nobody speaks in a photo')
  const turn = `rotate(-2 ${middle(full)[0]} ${middle(full)[1]})`
  return {
    ...layers,
    ink:
      paint(full, GROUND[p.ground]) +
      drawPlace('rays', { ground: p.ground, focus: middle(full), roll: input.roll }).back +
      `<g transform="${turn}">` +
      shape(roundRect(paper.x, paper.y, paper.w, paper.h, 6), WHITE, 9) +
      `<clipPath id="photo"><path d="${roundRect(picture.x, picture.y, picture.w, picture.h, 0)}"/></clipPath><g clip-path="url(#photo)">${layers.ink}</g>` +
      line(roundRect(picture.x, picture.y, picture.w, picture.h, 0), INK, 8) +
      `</g>`,
    letters: `<g transform="${turn}">${letters(words, middle(paper)[0], bottom(picture) + (138 - words.h) / 2, { fill: RED })}</g>`,
    problems,
  }
}

const closeScene = (p: ToonClosePanel, input: PanelInput): Layers =>
  people2layers({ ...p, actors: [p.actor], place: p.place ?? 'rays' }, input, { close: true })

/* ------------------------------------------------------------------ card */

/** The arm that holds the card up. */
function holding(f: Figure, x: number, y: number): string {
  const side = x < f.x ? -1 : 1
  const [sx, sy] = f.art.shoulder
  const a = spot(f, side * (sx - 10), sy + 16)
  const s = f.s
  const knots: Array<readonly [number, number, number]> = [
    [a[0], a[1], 31 * s],
    [(a[0] + x) / 2 + side * 6 * s, Math.max(a[1], y) + 66 * s, 27 * s],
    [x - side * 4 * s, y + 40 * s, 20 * s],
  ]
  const dark = f.art.sleeve === INK || f.art.sleeve.toLowerCase() === '#23303a'
  return (
    union(chain(knots, true, 5), f.art.sleeve, 8, dark ? 5 : 0) +
    at(x, y, s * 1.12, () => hand(f.art.hand, 'grip', f.art.skin), 0, side === -1 ? 1 : -1)
  )
}

/** Part of the card that disappears behind the person. */
function hides(f: Figure, card: Box): number {
  const w = (f.art.shoulder[0] + 24) * f.s
  const body: Box = f.art.hangs
    ? { x: f.x - w, y: -200, w: 2 * w, h: 200 + f.y }
    : { x: f.x - w, y: f.y + 20 * f.s, w: 2 * w, h: 900 }
  const all = [headBox(f), body, ...keepBoxes(f), ...asideBoxes(f)].reduce(
    (sum, b) => sum + common(b, card),
    0
  )
  return all / (card.w * card.h)
}

const HOLDS: ReadonlySet<string> = new Set(['rest', 'hold', 'point'])

export function cardScene(
  p: Pick<ToonCardPanel, 'ground' | 'place' | 'card' | 'reversed' | 'actor' | 'lines'>,
  input: PanelInput,
  badge?: string
): Layers {
  const area = safe(input.area)
  const setups: Array<Setup & { card: { x: number; y: number; h: number; turn: number } }> = []
  const bare = !p.actor || HOLDS.has(p.actor.arms ?? 'rest')
  const actor = p.actor && bare ? { ...p.actor, arms: 'rest' as const, prop: undefined } : p.actor
  const top = badge ? 26 : 6
  for (const share of [0.84, 0.76, 0.68, 0.6, 0.52, 0.44]) {
    const h = Math.min(area.h * share, 800)
    const w = h * 0.6
    if (!actor) {
      for (const fx of [0.5, 0, 1])
        for (const fy of [0.5, 0, 1]) {
          const turn = fx === 1 ? 4 : -4
          const b = cardBox(0, 0, h, turn)
          const x = area.x + b.w / 2 + fx * (area.w - b.w)
          const y = area.y + b.h / 2 + fy * (area.h - b.h)
          setups.push({
            figures: [],
            blocked: [grow(cardBox(x, y, h, turn), -14)],
            price: (0.84 - share) * 260 + (fx === 0.5 ? 0 : 10) + (fy === 0.5 ? 0 : 3),
            card: { x, y, h, turn },
          })
        }
      continue
    }
    if (w > area.w * 0.68) continue
    for (const side of [-1, 1] as const)
      for (const low of [0, 0.5, 1]) {
        const turn = side * 5
        const b = cardBox(0, 0, h, turn)
        const x = side < 0 ? area.x + b.w / 2 : right(area) - b.w / 2
        const y = area.y + top + b.h / 2 + low * Math.max(0, area.h * 0.94 - top - b.h)
        const box = cardBox(x, y, h, turn)
        for (const s of [1.75, 1.6, 1.45, 1.3, 1.16, 1.02])
          for (const seat of [150, 230, 310, 400])
            for (const fx of [0.7, 0.75, 0.66]) {
              const f = figure(
                actor,
                area.x + area.w * (side < 0 ? fx : 1 - fx),
                bottom(area) - seat,
                s,
                side
              )
              if (f.art.hangs) f.y = input.full.y + seat * 0.35
              else if (f.y + 338 * s < bottom(area)) continue
              const head = headBox(f)
              const over = common(head, box) / (head.w * head.h)
              const face = faceOval(f)
              const faceOver = common(
                { x: face.x - face.rx, y: face.y - face.ry, w: 2 * face.rx, h: 2 * face.ry },
                box
              )
              if (faceOver > 0 || over > 0.3) continue
              setups.push({
                figures: [f],
                blocked: [grow(box, -20)],
                price:
                  peoplePrice([f], area, 1.75) * 0.9 +
                  (0.84 - share) * 190 +
                  over * 90 +
                  hides(f, box) * 190 +
                  (side < 0 ? 0 : 4) +
                  Math.abs(low - 0.5) * 3,
                card: { x, y, h, turn },
              })
            }
      }
  }
  if (!setups.length) {
    // somebody very wide: the card stands behind
    const h = area.h * 0.5
    const x = area.x + area.w * 0.24
    const y = area.y + h * 0.56
    for (const s of peopleSetups(actor ? [actor] : [], area, {
      scales: [1.2, 1, 0.85],
      spots: [[[0.72, 0]]],
      blocked: [cardBox(x, y, h, -5)],
      ceiling: input.full.y,
    }))
      setups.push({ ...s, card: { x, y, h, turn: -5 } })
  }
  const solved = solve({ lines: p.lines, area, setups: named(setups, input) })
  const ground = groundFor(p.ground, actor ? [actor] : [])
  const c = (solved.setup as (typeof setups)[number]).card
  const f = solved.setup.figures[0]
  const w = c.h * 0.6
  let label = ''
  if (badge) {
    const b = block('shout', [badge], 62)
    const bx = c.x - w / 2 + 14
    const by = c.y - c.h / 2 + 12
    label = letters(b, bx, by - b.h / 2, { fill: PAPER })
    badge = oval(bx, by, 48, RED, 9)
  }
  // the hand grips the lower corner that is nearer to the person
  let grip: ((fs: Figure[]) => string) | undefined
  const busySide = f && f.art.busy === (c.x < f.x ? 'left' : 'right')
  if (f && bare && !f.art.hangs && !busySide) {
    const side = c.x < f.x ? 1 : -1
    const gx = c.x + side * (w / 2 - 16)
    const gy = Math.min(c.y + c.h / 2 - Math.max(60, c.h * 0.17), bottom(area) - 40)
    if (gy > spot(f, 0, 10)[1] - 40) grip = () => holding(f, gx, gy)
  }
  return compose(solved, input, ground, p.place ?? 'rays', {
    lines: p.lines,
    behind: cardAt(p.card, c.x, c.y, c.h, c.turn, p.reversed) + (badge ?? ''),
    between: grip,
    target: p.actor?.face === 'shock' || p.actor?.face === 'panic' ? undefined : [c.x, c.y],
    letters: label,
  })
}

/* ------------------------------------------------------------------ title */

export function titleScene(given: ToonTitlePanel, input: PanelInput): Layers {
  const p = { ...given, ground: groundFor(given.ground, given.actor ? [given.actor] : []) }
  const area = safe(input.area)
  const ground = GROUND[p.ground]
  const top = poster(
    p.big,
    p.actor
      ? { x: area.x, y: area.y + 14, w: area.w, h: area.h * 0.36 }
      : { x: area.x, y: area.y, w: area.w, h: area.h * (p.sub ? 0.7 : 0.9) },
    { ground: p.ground, turn: -3 }
  )
  let sub: { block: Block; box: Box } | null = null
  const problems = [...top.problems]
  if (p.sub) {
    const { text, lost } = cleanText('talk', p.sub)
    if (lost.length) problems.push(`no letter for ${lost.join(' ')}`)
    for (const size of [60, 54, 48, 43, 38]) {
      const options = breaks('talk', text, 3)
        .map((l) => block('talk', l, size))
        .filter((b) => b.w + 60 <= area.w)
      if (!options.length) continue
      const b = options[0]
      sub = {
        block: b,
        box: { x: area.x + (area.w - b.w - 56) / 2, y: 0, w: b.w + 56, h: b.h + 44 },
      }
      break
    }
    if (!sub && text) problems.push(`text does not fit: "${p.sub}"`)
  }
  const room = top.box.h + (sub ? sub.box.h + 34 : 0)
  // without a person the words stand in the middle
  const shift = p.actor ? 0 : (area.h - room) / 2
  if (sub) sub.box.y = area.y + (p.actor ? 14 : 0) + shift + top.box.h + 30
  const words =
    `<g transform="translate(0 ${shift})">${top.svg}</g>` +
    (sub
      ? letters(sub.block, sub.box.x + sub.box.w / 2, sub.box.y + (sub.box.h - sub.block.h) / 2, {
          fill: isDarkGround(p.ground) ? INK : PAPER,
        })
      : '')
  const plate = sub
    ? fill(
        roundRect(sub.box.x, sub.box.y, sub.box.w, sub.box.h, 3),
        isDarkGround(p.ground) ? PAPER : INK
      )
    : ''
  if (!p.actor) {
    return {
      ink:
        paint(input.full, ground) +
        drawPlace(p.place ?? 'rays', { ground: p.ground, focus: middle(area), roll: input.roll })
          .back +
        plate,
      letters: words,
      problems,
      who: [],
    }
  }
  const y = area.y + 14 + room + 14
  const rest = { ...area, y, h: bottom(area) - y }
  const solved = solve({
    lines: [],
    area: rest,
    setups: named(
      peopleSetups([p.actor], rest, {
        scales: [2.1, 1.95, 1.8, 1.65, 1.5, 1.35, 1.2, 1.05, 0.9],
        seats: [60, 110, 170],
        spots: [[[0.5, 0]]],
        ceiling: y - MARGIN,
      }),
      input
    ),
  })
  const layers = compose(solved, input, p.ground, p.place ?? 'rays', { lines: [], behind: plate })
  return { ...layers, letters: words + layers.letters, problems: [...problems, ...layers.problems] }
}

/* ------------------------------------------------------------------ split */

/** A label like a strip of tape: "What I said". */
function plate(
  raw: string,
  area: Box,
  dark: boolean,
  problems: string[]
): { ink: string; letters: string; box: Box } {
  const { text, lost } = cleanText('shout', raw.toUpperCase())
  if (lost.length) problems.push(`no letter for ${lost.join(' ')}`)
  let b: Block | null = null
  for (const size of [68, 60, 54, 48, 42]) {
    b =
      breaks('shout', text, 2)
        .map((l) => block('shout', l, size))
        .find((x) => x.w <= area.w * 0.56) ?? null
    if (b) break
  }
  if (!b) {
    problems.push(`text does not fit: "${raw}"`)
    b = block('shout', [text], 42)
  }
  const box: Box = { x: area.x - 26, y: area.y + 14, w: b.w + 62, h: b.h + 36 }
  return {
    ink: fill(
      `M${box.x} ${box.y + 4}L${right(box)} ${box.y - 4}L${right(box) - 9} ${bottom(box) + 3}L${box.x} ${bottom(box)}Z`,
      dark ? PAPER : INK
    ),
    letters: letters(b, area.x + 10, box.y + 18, { align: 'left', fill: dark ? INK : PAPER }),
    box: { ...box, x: area.x, w: right(box) - area.x },
  }
}

function splitScene(p: ToonSplitPanel, input: PanelInput): Layers {
  const { full, area } = input
  const h = area.h / 2
  const problems: string[] = []
  const parts = p.halves.map((given, i) => {
    const half = { ...given, ground: groundFor(given.ground, [given.actor]) }
    const box: Box = { x: full.x, y: area.y + i * h, w: full.w, h }
    const inner = safe({ ...box, y: box.y + (i ? 6 : 0), h: box.h - 6 })
    const label = plate(half.label, inner, isDarkGround(half.ground), problems)
    const labelBox = label.box
    const lines: ToonLine[] = half.line ? [{ who: half.actor.who, text: half.line }] : []
    const layers = ((): Layers => {
      const solved = solve({
        lines,
        area: inner,
        setups: peopleSetups([half.actor], inner, {
          scales: [1.6, 1.48, 1.36, 1.24, 1.12, 1.0, 0.9],
          seats: [34, 66, 100, 140],
          spots: [[[0.76, 0]], [[0.7, 0]], [[0.8, 0]]],
          blocked: [labelBox],
          ceiling: box.y,
        }),
      })
      return compose(
        solved,
        { ...input, full: box, area: inner },
        half.ground,
        i ? 'dots' : 'rays',
        {
          lines,
        }
      )
    })()
    const id = `half${i}`
    return {
      ink: `<clipPath id="${id}"><path d="${roundRect(box.x, box.y, box.w, box.h, 0)}"/></clipPath><g clip-path="url(#${id})">${layers.ink}${label.ink}</g>`,
      letters: label.letters + layers.letters,
      problems: layers.problems,
      who: layers.who,
    }
  })
  const y = area.y + h
  return {
    ink: parts.map((x) => x.ink).join('') + line(`M${full.x} ${y}L${right(full)} ${y}`, INK, 11),
    letters: parts.map((x) => x.letters).join(''),
    problems: [...problems, ...parts.flatMap((x) => x.problems)],
    who: parts.flatMap((x) => x.who),
  }
}

/* ------------------------------------------------------------------ chat */

const FACE_W = 128

/** Size of the letters, size of the owner's head, hidden part of it: the first that fits is taken. */
const CHAT_TRIES: ReadonlyArray<readonly [number, number, number]> = [
  [58, 1.6, 0],
  [52, 1.45, 0],
  [48, 1.3, 0],
  [48, 1.2, 0.35],
  [46, 1.2, 0.7],
  [43, 1.12, 1],
  [41, 1.05, 1],
]

/** A head in a round picture. */
function portrait(
  who: ToonWho,
  face: ToonFace,
  x: number,
  y: number,
  r: number,
  ground: string
): string {
  const f = figure({ who, face }, 0, 0, 1)
  // ears, horns and hats tell who it is, so nearly the whole head is in the round
  const b = headBox(f)
  const s = (2 * r) / Math.max(b.h * 0.98, b.w * 0.86)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const id = `face-${who}-${Math.round(x)}-${Math.round(y)}`
  return (
    oval(x, y, r, ground, 7) +
    `<clipPath id="${id}"><circle cx="${x}" cy="${y}" r="${r - 3}"/></clipPath><g clip-path="url(#${id})">` +
    withWeight(0.6, () =>
      at(
        x - cx * s,
        y - cy * s,
        s,
        () => f.art.body() + f.art.head(face, [0, 0]),
        f.art.hangs ? 180 : 0
      )
    ) +
    `</g><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${INK}" stroke-width="7"/>`
  )
}

interface Message {
  who: ToonWho
  mine: boolean
  block: Block
  w: number
  h: number
  face: boolean
  y: number
  /** the name above the first bubble of somebody, in a chat of many */
  name?: Block
}

function chatScene(p: ToonChatPanel, input: PanelInput): Layers {
  const { full, area } = input
  const problems: string[] = []
  const texts = p.messages
    .map((m) => {
      const { text, lost } = cleanText('talk', m.text)
      if (lost.length) problems.push(`no letter for ${lost.join(' ')}`)
      return { who: m.who, text }
    })
    .filter((m) => m.text)
  const tight = area.h < 900
  const phone: Box = {
    x: full.x + 38,
    y: area.y + (tight ? 12 : 30),
    w: full.w - 76,
    h: bottom(full) - area.y + 60,
  }
  const screen: Box = { x: phone.x + 24, y: phone.y + 34, w: phone.w - 48, h: phone.h }
  const head = tight ? 92 : 112
  const top = screen.y + head + (tight ? 16 : 22)
  const wide = screen.w - FACE_W - 74
  const big = head / 2
  const others = [...new Set(texts.filter((m) => m.who !== p.me).map((m) => m.who))]

  const faceOf = (size: number): number => (size < 41 ? 100 : FACE_W)
  const lay = (size: number, end: number): Message[] | null => {
    const pad = PAD.say
    const small = size < 41
    let y = top
    const out: Message[] = []
    for (const [i, m] of texts.entries()) {
      const mine = m.who === p.me
      const options = breaks('talk', m.text, 4)
        .map((l) => block('talk', l, size))
        .filter((b) => b.w + 2 * pad.x <= wide)
      if (!options.length) return null
      const b = options[0]
      const h = b.h + (small ? 30 : 40)
      const face = !mine && texts[i - 1]?.who !== m.who
      const name =
        face && others.length > 1
          ? block('shout', [(nameOf(m.who)?.[0] ?? m.who).toUpperCase()], 29)
          : undefined
      if (name) y += name.h + 7
      const block0 = Math.max(h, face ? faceOf(size) * 0.92 : 0)
      out.push({ who: m.who, mine, block: b, w: Math.max(96, b.w + 2 * pad.x), h, face, y, name })
      y += block0 + (texts[i + 1] && texts[i + 1].who === m.who ? 12 : small ? 13 : 24)
    }
    return y - 14 <= end ? out : null
  }

  // the owner of the phone stands in front of it when there is room for a real face
  let list: Message[] | null = null
  let owner: Figure | null = null
  const floor = bottom(area)
  search: for (const [size, s, chin] of CHAT_TRIES) {
    const f = figure(
      { who: p.me, face: input.mood(p.me, lastOf(texts, p.me)), look: 'up' },
      0,
      0,
      s,
      -1
    )
    f.x = area.x + area.w * 0.5 - (headBox(f).x + headBox(f).w / 2)
    // chin = 0 shows the whole head, 1 only what is above the eyes' lower edge
    const whole = floor - 46 * s
    const eyes = floor - (f.art.mouth[1] - 78 + 46) * s
    f.y = f.art.hangs ? floor - (300 - 60 * chin) * s : whole + (eyes - whole) * chin
    list = lay(size, headBox(f).y - 8)
    if (list) {
      owner = f
      break search
    }
  }
  if (!list)
    for (const size of [58, 53, 48, 44, 40, 37, 34]) if ((list = lay(size, floor + 4))) break
  if (!list) {
    problems.push('the chat does not fit on the phone')
    list = lay(34, Infinity) ?? []
  }

  // the phone ends behind its owner: a head inside the screen would look like a part of the chat
  if (owner) phone.h = headBox(owner).y + headBox(owner).h * 0.5 - phone.y
  screen.h = owner ? phone.h - 34 - 24 : phone.h
  const plates = owner ? platesOf([owner], input) : []
  let ink =
    paint(full, GROUND[p.ground]) +
    drawPlace(p.place ?? 'rays', { ground: p.ground, focus: middle(area), roll: input.roll }).back +
    shape(roundRect(phone.x, phone.y, phone.w, phone.h, 58), INK, 9) +
    shape(roundRect(screen.x, screen.y, screen.w, screen.h, 34), WHITE, 0) +
    fill(
      `M${screen.x} ${screen.y + head}V${screen.y + 34}Q${screen.x} ${screen.y} ${screen.x + 34} ${screen.y}H${right(screen) - 34}Q${right(screen)} ${screen.y} ${right(screen)} ${screen.y + 34}V${screen.y + head}Z`,
      p.ground === 'sand' ? TONE.cream : SAND
    ) +
    line(`M${screen.x} ${screen.y + head}H${right(screen)}`, INK, 7) +
    line(
      `M${screen.x + 44} ${screen.y + big - 19}L${screen.x + 26} ${screen.y + big}L${screen.x + 44} ${screen.y + big + 19}`,
      INK,
      9
    )
  let words = ''
  const { text: title } = cleanText('talk', p.title)
  let size = 50
  while (size > 32 && textWidth('talk', title, size) > screen.w - 200) size -= 2
  const name = block('talk', [title], size)
  if (others.length === 1)
    ink += portrait(
      others[0],
      input.mood(others[0], lastOf(texts, others[0])),
      screen.x + 106,
      screen.y + big,
      big - 13,
      PAPER
    )
  words += letters(
    name,
    screen.x + (others.length === 1 ? 168 : 74),
    screen.y + big - (size * 0.67) / 2,
    {
      align: 'left',
    }
  )
  for (const m of list) {
    const d = faceOf(m.block.size)
    const x = m.mine ? right(screen) - 22 - m.w : screen.x + 22 + FACE_W + 12
    if (m.face)
      ink += portrait(
        m.who,
        input.mood(m.who, m.block.lines.join(' ')),
        screen.x + 20 + FACE_W / 2,
        m.y + d / 2 - 4,
        d / 2 - 4,
        PAPER
      )
    if (m.name) words += letters(m.name, x + 6, m.y - m.name.h - 6, { align: 'left' })
    const r = Math.min(30, m.h / 2 - 2)
    ink += shape(roundRect(x, m.y, m.w, m.h, r), m.mine ? RED : SAND, 7)
    words += letters(m.block, x + PAD.say.x, m.y + (m.h - m.block.h) / 2, {
      align: 'left',
      fill: m.mine ? PAPER : INK,
    })
  }
  if (owner) ink += drawBody(owner) + drawHead(owner, lookOf(owner))
  return {
    ink,
    letters: words + plates.map((x) => x.letters).join(''),
    problems,
    who: [...new Set(texts.map((t) => t.who).concat(p.me))],
    over: plates.map((x) => x.ink).join(''),
  }
}

const lastOf = (list: ReadonlyArray<{ who: ToonWho; text: string }>, who: ToonWho): string =>
  [...list].reverse().find((m) => m.who === who)?.text ?? ''

/* ------------------------------------------------------------------ all */

export function panelLayers(p: ToonPanel, input: PanelInput): Layers {
  switch (p.scene) {
    case 'stage':
      return stageScene(p, input)
    case 'close':
      return closeScene(p, input)
    case 'card':
      return cardScene(p, input)
    case 'title':
      return titleScene(p, input)
    case 'split':
      return splitScene(p, input)
    case 'chat':
      return chatScene(p, input)
  }
}
